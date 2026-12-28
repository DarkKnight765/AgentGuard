import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { AuditLog, Approval } from '@prisma/client';
import { allowedOrigin } from '../lib/origins';
import { verifySession } from '../middleware/adminAuth';

let io: Server | null = null;

export function initSocketServer(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    allowRequest: (req, done) => done(null, allowedOrigin(req.headers.origin)),
    cors: {
      origin: (origin, done) => done(null, allowedOrigin(origin)),
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const user = verifySession(socket.handshake.auth.token);
      const expires = setTimeout(() => socket.disconnect(true), user.exp! * 1000 - Date.now());
      socket.once('disconnect', () => clearTimeout(expires));
      next();
    } catch {
      next(new Error('Administrator session required'));
    }
  });

  io.on('connection', (socket: Socket) => {
    console.log(`[Socket] Client connected: ${socket.id}`);

    socket.on('disconnect', () => {
      console.log(`[Socket] Client disconnected: ${socket.id}`);
    });
  });

  console.log('[Socket] Server initialized');
  return io;
}

/**
 * Get the Socket.io server instance.
 */
export function getIO(): Server {
  if (!io) throw new Error('Socket.io not initialized — call initSocketServer first');
  return io;
}

// ─── Event Emission Helpers ─────────────────────────────────────
// These match the WebSocket events from spec §13:
//   audit:new, approval:new, approval:resolved, agent:status

export function emitAuditNew(auditLog: AuditLog): void {
  if (io) io.emit('audit:new', auditLog);
}

export function emitApprovalNew(approval: Approval & { auditLog?: AuditLog }): void {
  if (io) io.emit('approval:new', { id: approval.id, status: approval.status, auditLog: approval.auditLog });
}

export function emitApprovalResolved(approvalId: string, status: string): void {
  if (io) io.emit('approval:resolved', { approvalId, status });
}

export function emitAgentStatus(agentId: string, status: string): void {
  if (io) io.emit('agent:status', { agentId, status });
}
