import { io, type Socket } from 'socket.io-client';
import { API_URL } from './api';

let socket: Socket | null = null;

/** Lazily create (and reuse) the authenticated realtime connection. */
export function getSocket(token: string): Socket {
  if (socket && socket.connected) return socket;
  socket?.close();
  socket = io(API_URL, {
    auth: { token },
    transports: ['websocket'],
    autoConnect: true,
  });
  return socket;
}

export function closeSocket(): void {
  socket?.close();
  socket = null;
}
