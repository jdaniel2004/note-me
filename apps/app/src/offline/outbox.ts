import { useEffect, useState } from 'react';
import type { CreateOrderDto } from '@noteme/shared';
import { apiFetch, ApiError } from '../api';
import { readJson, writeJson } from './storage';

export interface OutboxOp {
  id: string;
  kind: 'SEND_ORDER';
  payload: CreateOrderDto;
  createdAt: string;
}
export interface FailedOp {
  op: OutboxOp;
  error: string;
}

const QUEUE_KEY = 'noteme.outbox.queue';
const FAILED_KEY = 'noteme.outbox.failed';

let queue: OutboxOp[] = [];
let failed: FailedOp[] = [];
let loaded = false;
let flushing = false;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((l) => l());
}

async function ensureLoaded(): Promise<void> {
  if (loaded) return;
  queue = (await readJson<OutboxOp[]>(QUEUE_KEY)) ?? [];
  failed = (await readJson<FailedOp[]>(FAILED_KEY)) ?? [];
  loaded = true;
  notify();
}

async function persist(): Promise<void> {
  await writeJson(QUEUE_KEY, queue);
  await writeJson(FAILED_KEY, failed);
}

/** Queue an order to be sent when connectivity returns. */
export async function enqueueOrder(payload: CreateOrderDto): Promise<void> {
  await ensureLoaded();
  queue.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    kind: 'SEND_ORDER',
    payload,
    createdAt: new Date().toISOString(),
  });
  await persist();
  notify();
}

/**
 * Try to send everything in the queue, in order. Server rejections (4xx, e.g.
 * out of stock) move the op to a "failed" list so it doesn't block the queue;
 * network errors stop the flush and keep the queue for a later retry.
 */
export async function flushOutbox(token: string): Promise<{ sent: number; rejected: number }> {
  await ensureLoaded();
  if (flushing || queue.length === 0) return { sent: 0, rejected: 0 };
  flushing = true;
  let sent = 0;
  let rejected = 0;
  try {
    while (queue.length) {
      const op = queue[0];
      if (!op) break;
      try {
        await apiFetch('/orders', { method: 'POST', token, body: op.payload });
        queue.shift();
        sent++;
        await persist();
        notify();
      } catch (e) {
        if (e instanceof ApiError) {
          queue.shift();
          failed.push({ op, error: e.message });
          rejected++;
          await persist();
          notify();
        } else {
          break; // offline / network error — keep the rest for later
        }
      }
    }
  } finally {
    flushing = false;
  }
  return { sent, rejected };
}

export async function clearFailed(): Promise<void> {
  await ensureLoaded();
  failed = [];
  await persist();
  notify();
}

/** Subscribe to queue changes; returns the live pending count + failures. */
export function useOutbox(): { pending: number; failed: FailedOp[] } {
  const [, force] = useState(0);
  useEffect(() => {
    const update = () => force((n) => n + 1);
    listeners.add(update);
    void ensureLoaded();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return { pending: queue.length, failed };
}
