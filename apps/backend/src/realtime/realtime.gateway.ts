import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import {
  SocketEvent,
  type KdsOrderView,
  type TableReadyPayload,
  type TableStateChangedPayload,
} from '@noteme/shared';

/** Per-restaurant room name so realtime traffic is tenant-isolated. */
const room = (restaurantId: string) => `restaurant:${restaurantId}`;

@WebSocketGateway({ cors: { origin: '*' } })
export class RealtimeGateway implements OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(private readonly jwt: JwtService) {}

  /** Authenticate the socket from its handshake and join its restaurant room. */
  async handleConnection(client: Socket): Promise<void> {
    const token =
      (client.handshake.auth?.token as string | undefined) ??
      (client.handshake.headers?.authorization as string | undefined)?.replace(
        'Bearer ',
        '',
      );
    if (!token) {
      client.disconnect(true);
      return;
    }
    try {
      const payload = await this.jwt.verifyAsync(token);
      client.data.restaurantId = payload.rid;
      client.data.userId = payload.sub;
      await client.join(room(payload.rid));
      this.logger.debug(`socket ${client.id} joined ${room(payload.rid)}`);
    } catch {
      client.disconnect(true);
    }
  }

  // --- Emitters used by services ---

  orderNew(restaurantId: string, order: KdsOrderView): void {
    this.server.to(room(restaurantId)).emit(SocketEvent.ORDER_NEW, order);
  }

  orderUpdated(restaurantId: string, order: KdsOrderView): void {
    this.server.to(room(restaurantId)).emit(SocketEvent.ORDER_UPDATED, order);
  }

  tableStateChanged(restaurantId: string, payload: TableStateChangedPayload): void {
    this.server.to(room(restaurantId)).emit(SocketEvent.TABLE_STATE_CHANGED, payload);
  }

  tableReady(restaurantId: string, payload: TableReadyPayload): void {
    this.server.to(room(restaurantId)).emit(SocketEvent.TABLE_READY, payload);
  }
}
