import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import express from 'express';
import { adminAuth } from './middleware/adminAuth';
import { allowedOrigin } from './lib/origins';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import http from 'http';
import { initSocketServer } from './services/socket';
import { initPolicyEngine } from './services/policyEngine';
import redis from './lib/redis';
import prisma from './lib/prisma';

// Route imports
import agentsRouter from './routes/agents';
import gatewayRouter from './routes/gateway';
import auditRouter from './routes/audit';
import policiesRouter from './routes/policies';
import approvalsRouter from './routes/approvals';
import authRouter from './routes/auth';

export const app = express();
const server = http.createServer(app);

// ─── Middleware ──────────────────────────────────────────────────

app.use(helmet());
app.use((req, res, next) => {
  if (!allowedOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Untrusted request origin' });
    return;
  }
  next();
});
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(cookieParser());

// ─── Routes ─────────────────────────────────────────────────────

app.use('/api/auth', authRouter);
app.use('/api/agents', adminAuth, agentsRouter);
app.use('/api/gateway', gatewayRouter);
app.use('/api/audit', adminAuth, auditRouter);
app.use('/api/policies', adminAuth, policiesRouter);
app.use('/api/approvals', adminAuth, approvalsRouter);

// Health check
app.get('/api/health', async (_req, res) => {
  try {
    if (redis.status !== 'ready') throw new Error('Redis unavailable');
    await Promise.all([redis.ping(), prisma.agent.findFirst({ select: { id: true } })]);
  } catch {
    res.status(503).json({ status: 'unavailable' });
    return;
  }
  res.json({
    status: 'ok',
    revision: process.env.RENDER_GIT_COMMIT?.slice(0, 12) || 'local',
    timestamp: new Date().toISOString(),
  });
});

// ─── Start Server ───────────────────────────────────────────────

const PORT = parseInt(process.env.PORT || '3001', 10);

async function start() {
  try {
    // Connect Redis
    await redis.connect();
    console.log('[Server] Redis connected');

    // Verify Postgres connection
    await prisma.$connect();
    console.log('[Server] Postgres connected');

    // Load precompiled OPA/WASM policy
    await initPolicyEngine();
    console.log('[Server] Policy engine ready');

    const host = process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');
    server.listen(PORT, host, () => {
      console.log(`[Server] AgentGuard backend running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('[Server] Failed to start:', err);
    process.exit(1);
  }
}

// ─── Graceful Shutdown ──────────────────────────────────────────

async function shutdown() {
  console.log('\n[Server] Shutting down...');
  server.close();
  await redis.quit();
  await prisma.$disconnect();
  console.log('[Server] Cleanup complete');
  process.exit(0);
}

if (require.main === module) {
  initSocketServer(server);
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  start();
}
