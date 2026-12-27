import { Router, Request, Response } from 'express';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import prisma from '../lib/prisma';

const router = Router();

// ─── GET /api/policies/:agentId — Fetch current Rego source ────
// Read-only for the MVP. The actual enforcement comes from the
// precompiled policy.wasm, not from this stored source.

router.get('/:agentId', async (req: Request, res: Response) => {
  const agentId = req.params.agentId as string;

  try {
    const policy = await prisma.policy.findFirst({
      where: { agentId },
      orderBy: { version: 'desc' },
      select: {
        id: true,
        regoSource: true,
        version: true,
        updatedAt: true,
      },
    });

    if (policy) {
      res.json(policy);
      return;
    }

    // Newly registered agents use the shared policy without a seeded Policy row.
    const agent = await prisma.agent.findUnique({ where: { id: agentId }, select: { id: true } });
    if (!agent) {
      res.status(404).json({ error: 'Agent not found' });
      return;
    }
    const source = path.resolve(__dirname, '../../../policies/base.rego');
    const [regoSource, info] = await Promise.all([readFile(source, 'utf8'), stat(source)]);
    res.json({ id: 'base', version: 1, regoSource, updatedAt: info.mtime });
  } catch (err) {
    console.error('[Policies] Fetch error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
