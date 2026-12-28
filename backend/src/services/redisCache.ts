import redis from '../lib/redis';
import prisma from '../lib/prisma';

const statusKey = (id: string) => `agent:${id}:status`;

export async function getAgentStatus(agentId: string): Promise<string> {
  const key = statusKey(agentId);
  const cached = await redis.get(key);
  if (cached) return cached;

  const agent = await prisma.agent.findUniqueOrThrow({
    where: { id: agentId },
    select: { status: true },
  });
  // A concurrent suspension takes precedence over this cache fill.
  if (await redis.set(key, agent.status, 'NX')) return agent.status;
  return (await redis.get(key)) ?? 'suspended';
}

// The admin route updates PostgreSQL first, then publishes the new status.
export async function setAgentStatus(agentId: string, status: string): Promise<void> {
  await redis.set(statusKey(agentId), status);
}

export async function invalidateAgent(agentId: string): Promise<void> {
  const keys = await redis.keys(`agent:${agentId}:*`);
  if (keys.length) await redis.del(...keys);
}

// Retain the 48-hour operational counter. Dashboard totals come from the audit log.
export async function incrementCallCounter(agentId: string): Promise<void> {
  const day = new Date().toISOString().slice(0, 10);
  const key = `agent:${agentId}:calls:${day}`;
  if (await redis.incr(key) === 1) await redis.expire(key, 48 * 60 * 60);
}
