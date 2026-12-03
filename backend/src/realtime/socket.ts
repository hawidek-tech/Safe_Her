import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import cookie from 'cookie-parser';
import { env } from '../config/env.js';
import { resolveSession, SESSION_COOKIE } from '../middleware/auth.js';

let io: Server | null = null;

/**
 * Real-time updates. Clients authenticate with the same httpOnly session cookie and are
 * joined to rooms they are entitled to: their own user room, their organisation room
 * (org staff), or the admin room. Payloads carry IDs/statuses only, never report content.
 */
export function initRealtime(server: HttpServer) {
  io = new Server(server, { cors: { origin: env.FRONTEND_ORIGIN, credentials: true }, path: '/socket.io' });
  const parse = cookie();
  io.use((socket, next) => {
    const req = socket.request as Parameters<typeof parse>[0];
    parse(req, {} as never, async () => {
      const user = await resolveSession((req as unknown as { cookies?: Record<string, string> }).cookies?.[SESSION_COOKIE]);
      if (!user) return next(new Error('unauthorized'));
      socket.data.user = user;
      next();
    });
  });
  io.on('connection', (socket) => {
    const user = socket.data.user as { id: string; role: string; organizationId: string | null };
    socket.join(`user:${user.id}`);
    if (user.role === 'ORG_STAFF' && user.organizationId) socket.join(`org:${user.organizationId}`);
    if (user.role === 'ADMIN') socket.join('admins');
    if (user.role === 'VERIFIED_VOLUNTEER' || user.role === 'SUPPORT_WORKER') socket.join(`responder:${user.id}`);
    socket.join(`session:${(user as { sessionId?: string }).sessionId}`);
  });
  return io;
}

export const emitToUser = (userId: string, event: string, payload: unknown) => io?.to(`user:${userId}`).emit(event, payload);
export const emitToOrg = (orgId: string, event: string, payload: unknown) => io?.to(`org:${orgId}`).emit(event, payload);
export const emitToAdmins = (event: string, payload: unknown) => io?.to('admins').emit(event, payload);
export const emitToResponderUser = (userId: string, event: string, payload: unknown) => io?.to(`responder:${userId}`).emit(event, payload);

/** Closes realtime connections when a session is revoked (logout, deactivation, password change). */
export function disconnectSession(sessionId: string) {
  io?.in(`session:${sessionId}`).disconnectSockets(true);
}
export function disconnectUser(userId: string) {
  io?.in(`user:${userId}`).disconnectSockets(true);
}
