/**
 * Socket.IO event contract shared by the backend gateway and the mobile client.
 * Clients join a per-restaurant room so realtime traffic is tenant-isolated.
 */
import type { OrderState, TableState } from './enums';

export const SocketEvent = {
  // client -> server
  JOIN: 'join', // { restaurantId } (auth carried in handshake)

  // server -> KDS clients
  ORDER_NEW: 'order:new',
  ORDER_UPDATED: 'order:updated',

  // server -> POS clients
  ORDER_STATE_CHANGED: 'order:state_changed',
  TABLE_STATE_CHANGED: 'table:state_changed',
  TABLE_READY: 'table:ready', // triggers the "table is ready" device notification
} as const;
export type SocketEvent = (typeof SocketEvent)[keyof typeof SocketEvent];

export interface OrderItemView {
  id: string;
  productName: string;
  quantity: number;
  modifiers: string[];
  notes?: string;
}

/** Plain-text-friendly payload the KDS renders (requests appear as plain text). */
export interface KdsOrderView {
  id: string;
  shortCode: number; // ordering / sequence within the day
  tableLabel: string;
  roomName: string;
  items: OrderItemView[];
  state: OrderState;
  createdAt: string; // ISO (informational)
  /**
   * Seconds since the order was sent, computed by the server. The KDS anchors
   * this to its own clock on arrival and counts up locally — immune to any
   * device/server clock skew (which otherwise made the timer stick at 0:00).
   */
  ageSeconds: number;
}

export interface TableStateChangedPayload {
  tableId: string;
  state: TableState;
}

export interface TableReadyPayload {
  tableId: string;
  tableLabel: string;
  orderId: string;
}
