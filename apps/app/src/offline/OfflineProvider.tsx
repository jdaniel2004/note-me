import React, { useEffect } from 'react';
import { useAuth } from '../auth';
import { useOnline } from './net';
import { flushOutbox } from './outbox';

/**
 * Flushes the write outbox whenever connectivity returns (and periodically as a
 * safety net). Renders its children unchanged.
 */
export function OfflineProvider({ children }: { children: React.ReactNode }) {
  const { token } = useAuth();
  const online = useOnline();

  useEffect(() => {
    if (online && token) void flushOutbox(token);
  }, [online, token]);

  useEffect(() => {
    if (!token) return;
    const id = setInterval(() => {
      void flushOutbox(token);
    }, 20000);
    return () => clearInterval(id);
  }, [token]);

  return <>{children}</>;
}
