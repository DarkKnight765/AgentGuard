import { Router, Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { displayApproval } from '../services/requests';

const router = Router();

// ─── Query Validation ───────────────────────────────────────────

const auditQuerySchema = z.object({
  agentId: z.string().uuid().optional(),
  decision: z.enum(['allow', 'deny', 'needs_approval']).optional(),
  tool: z.string().trim().min(1).max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
});

const PAGE_SIZE = 20;

// Aggregate over the period, independently of audit-table pagination and filters.
router.get('/summary', async (req: Request, res: Response) => {
  const period = z.enum(['24h', '7d']).default('24h').safeParse(req.query.period);
  if (!period.success) {
    res.status(400).json({ error: 'Invalid period' });
    return;
  }
  const hour = period.data === '24h';
  const size = (hour ? 1 : 24) * 3600000;
  const count = hour ? 24 : 7;
  const now = Date.now();
  const start = Math.floor(now / size) * size - size * (count - 1);
  try {
    const rows = await prisma.$queryRaw<Array<{
      bucket: Date; decision: string; calls: number; latency: number;
    }>>`
      SELECT date_trunc(${hour ? 'hour' : 'day'}::text, "createdAt") AS bucket,
             decision, count(*)::int AS calls, sum("latencyMs")::float8 AS latency
      FROM "AuditLog"
      WHERE "createdAt" >= ${new Date(start)} AND "createdAt" <= ${new Date(now)}
      GROUP BY 1, 2
    `;
    const buckets = Array.from({ length: count }, (_, i) => ({
      time: start + i * size, allow: 0, deny: 0, needs_approval: 0, latency: 0,
    }));
    for (const { bucket, decision, calls, latency } of rows) {
      const item = buckets[(bucket.getTime() - start) / size];
      if (item && (decision === 'allow' || decision === 'deny' || decision === 'needs_approval')) {
        item[decision] += calls;
        item.latency += latency;
      }
    }
    res.json(buckets);
  } catch (err) {
    console.error('[Audit] Summary error:', err);
    res.status(500).json({ error: 'Unable to load activity totals' });
  }
});

// ─── GET /api/audit — Paginated, filterable audit log ───────────

router.get('/', async (req: Request, res: Response) => {
  const parsed = auditQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const { agentId, decision, tool, page } = parsed.data;

  // Build filter conditions
  const where: any = {};
  if (agentId) where.agentId = agentId;
  if (decision) where.decision = decision;
  if (tool) where.tool = { contains: tool.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' };

  try {
    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: {
          agent: {
            select: { id: true, name: true, role: true },
          },
          approval: {
            select: { id: true, status: true, expiresAt: true, claimedAt: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.auditLog.count({ where }),
    ]);

    res.json({
      data: logs.map(log => ({
        ...log, approval: log.approval && displayApproval(log.approval),
      })),
      pagination: {
        page,
        pageSize: PAGE_SIZE,
        total,
        totalPages: Math.ceil(total / PAGE_SIZE),
      },
    });
  } catch (err) {
    console.error('[Audit] List error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
