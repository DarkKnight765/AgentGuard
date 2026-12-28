import { Router } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma';
import { agentAuth } from '../middleware/agentAuth';
import { getAgentStatus, incrementCallCounter } from '../services/redisCache';
import { emitAuditNew, emitApprovalNew, emitApprovalResolved } from '../services/socket';
import { evaluatePolicy, toDecision } from '../services/policyEngine';
import { APPROVAL_WINDOW_MS, argumentPreview, requestHash } from '../services/requests';

const router = Router();
const checkSchema = z.strictObject({
  tool: z.string().min(1).max(200),
  args: z.record(z.string(), z.unknown()).optional().default({}),
});
const claimSchema = checkSchema.extend({ approvalId: z.uuid() });

// The server decides. Only the calling application can run the tool.
router.post('/check', agentAuth, async (req, res) => {
  const start = Date.now();
  const agent = req.agent!;
  const parsed = checkSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Expected a tool name and an optional arguments object' });
    return;
  }

  const { tool, args } = parsed.data;
  try {
    const suspended = agent.status !== 'active' || await getAgentStatus(agent.id) !== 'active';
    const decision = suspended ? 'deny' : toDecision(evaluatePolicy({ role: agent.role, tool, args }));
    const latencyMs = Date.now() - start;
    const needsReview = decision === 'needs_approval';

    // One nested write ensures a pending audit event always has a matching request.
    const { approval, ...audit } = await prisma.auditLog.create({
      data: {
        agentId: agent.id, tool, decision, latencyMs, argsSummary: argumentPreview(args),
        approval: needsReview ? {
          create: {
            requestHash: requestHash(tool, args),
            expiresAt: new Date(Date.now() + APPROVAL_WINDOW_MS),
          },
        } : undefined,
      },
      include: { approval: true },
    });
    emitAuditNew(audit);
    if (approval) emitApprovalNew({ ...approval, auditLog: audit });
    await incrementCallCounter(agent.id);
    res.json({
      decision, latencyMs, approvalId: approval?.id, expiresAt: approval?.expiresAt,
      reason: suspended ? 'Agent is suspended' : undefined,
    });
  } catch {
    res.status(503).json({ error: 'Unable to check this request' });
  }
});

// Poll with the original key and payload. Only a successful claim returns allow.
router.post('/claim', agentAuth, async (req, res) => {
  const parsed = claimSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Expected approvalId and the original tool request' });
    return;
  }
  const { approvalId, tool, args } = parsed.data;
  const agent = req.agent!;
  try {
    // The agent may have been suspended or lost its role while waiting.
    if (agent.status !== 'active' || await getAgentStatus(agent.id) !== 'active' ||
        toDecision(evaluatePolicy({ role: agent.role, tool, args })) !== 'needs_approval') {
      res.json({ decision: 'deny' });
      return;
    }

    const match = {
      id: approvalId,
      requestHash: requestHash(tool, args),
      auditLog: { agentId: agent.id, tool, agent: { role: agent.role, status: 'active' } },
      claimedAt: null,
    };
    const approval = await prisma.approval.findFirst({
      where: { ...match, expiresAt: { gt: new Date() } },
      select: { status: true },
    });
    if (approval?.status === 'pending') {
      res.json({ decision: 'needs_approval', approvalId });
      return;
    }
    if (approval?.status !== 'approved') {
      res.json({ decision: 'deny' });
      return;
    }

    // Check and mark in the SAME database write. Concurrent retries cannot both win.
    const now = new Date();
    const result = await prisma.approval.updateMany({
      where: { ...match, status: 'approved', expiresAt: { gt: now } },
      data: { claimedAt: now },
    });
    if (result.count === 1) emitApprovalResolved(approvalId, 'claimed');
    res.json({ decision: result.count === 1 ? 'allow' : 'deny' });
  } catch {
    res.status(503).json({ error: 'Unable to claim this request' });
  }
});

export default router;
