import type { Agent, Approval, AuditLog, Bucket } from './api'
import type { Services, Verdict } from './workspace'
import source from '../../../policies/base.rego?raw'
import wasm from '../../../policies/out/policy.wasm?url'
import { loadPolicy } from '@open-policy-agent/opa-wasm'

const day = 86400000
const started = Date.now()
const samples = [
  ['Release Pilot', 'Platform', 'deployer'],
  ['Docs Assistant', 'Developer Experience', 'reader'],
  ['Infra Monitor', 'Infrastructure', 'reader'],
  ['Build Runner', 'Engineering', 'deployer'],
  ['Support Bot', 'Support', 'reader'],
  ['Archive Worker', 'Data', 'reader'],
]
const allowed = [
  'read_repository',
  'get_metrics',
  'read_logs',
  'get_issues',
  'read_config',
  'get_status',
]

// Sample history is synthetic. Each new check evaluates the same compiled policy as the gateway.
export function createDemo(): Services {
  let agents: Agent[] = samples.map(([name, owner, role], i) => ({
    id: 'demo-' + i,
    name,
    owner,
    role,
    status: i === 5 ? 'suspended' : 'active',
    createdAt: new Date(started - day * (i + 2)).toISOString(),
  }))
  const logs: AuditLog[] = [],
    approvals: Approval[] = []
  function record(
    agent: Agent,
    tool: string,
    decision: Verdict,
    latencyMs: number,
    time: number,
    args: string,
  ) {
    const createdAt = new Date(time).toISOString()
    const id = 'event-' + logs.length
    const log: AuditLog = {
      id,
      agentId: agent.id,
      agent,
      tool,
      decision,
      latencyMs,
      argsSummary: args,
      createdAt,
    }
    if (decision === 'needs_approval') {
      const ref = { id: 'approval-' + id, status: 'pending' }
      log.approval = ref
      approvals.unshift({
        ...ref,
        auditLogId: id,
        createdAt,
        reviewedAt: null,
        reviewedBy: null,
        auditLog: { ...log, agent },
      })
    }
    logs.unshift(log)
    return log.approval?.id
  }
  const hour = day / 24
  for (let h = 167; h >= 0; h--) {
    const count = 8 + Math.floor((Math.sin(h * 0.72) + 1) * 9 + ((h * 19) % 12))
    const start = Math.floor(started / hour) * hour - h * hour
    for (let i = 0; i < count; i++) {
      const agent = agents[(i + h) % 5]
      const deny = (i * 7 + h) % 13 < 2
      const tool = deny ? 'write_repository' : allowed[(i + 2 * h) % allowed.length]
      record(
        agent,
        tool,
        deny ? 'deny' : 'allow',
        1 + ((i + h) % 5),
        start +
          Math.floor((i / (count + 1)) * Math.min(hour, Math.max(0, started - start - 780000))),
        '{}',
      )
    }
  }
  record(
    agents[3],
    'delete_repository',
    'needs_approval',
    3,
    started - 640000,
    '{"repository":"sandbox"}',
  )
  record(agents[1], 'write_repository', 'deny', 2, started - 212000, '{"branch":"main"}')
  record(
    agents[0],
    'deploy_production',
    'needs_approval',
    4,
    started - 149000,
    '{"service":"checkout","branch":"main"}',
  )
  record(agents[2], 'get_metrics', 'allow', 1, started - 31000, '{"window":"1h"}')
  logs.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  let engine: Awaited<ReturnType<typeof loadPolicy>> | undefined
  return {
    agents: async () => agents,
    create: async (data) => {
      const agent = {
        ...data,
        id: crypto.randomUUID(),
        status: 'active',
        createdAt: new Date().toISOString(),
      }
      agents = [agent, ...agents]
      return agent
    },
    update: async (id, changes) => {
      agents = agents.map((a) => (a.id === id ? { ...a, ...changes } : a))
      return agents.find((a) => a.id === id)!
    },
    policy: async () => ({
      id: 'base',
      version: 2,
      regoSource: source,
      updatedAt: new Date(started).toISOString(),
    }),
    approvals: async (status) =>
      approvals.filter((r) => !status || status === r.status).map((r) => ({ ...r })),
    decide: async (id, choice) => {
      const item = approvals.find((r) => r.id === id && r.status === 'pending')
      if (!item) throw Error('Already reviewed')
      item.status = choice === 'approve' ? 'approved' : 'denied'
      item.reviewedAt = new Date().toISOString()
      item.reviewedBy = 'Demo reviewer'
      const log = logs.find((l) => l.id === item.auditLogId)!
      log.approval = { id, status: item.status }
      return { ...item }
    },
    audit: async ({ tool, agentId, decision, page = 1 }) => {
      const all = logs.filter(
        (r) =>
          (!agentId || agentId === r.agentId) &&
          (!tool || r.tool.toLowerCase().includes(tool.toLowerCase())) &&
          (!decision || decision === r.decision),
      )
      return {
        data: all.slice((page - 1) * 20, page * 20).map((l) => ({ ...l })),
        pagination: {
          page,
          pageSize: 20,
          total: all.length,
          totalPages: Math.ceil(all.length / 20),
        },
      }
    },
    summary: async (period) => {
      const size = period === '24h' ? hour : day,
        count = period === '24h' ? 24 : 7
      const start = (Math.floor(Date.now() / size) - count + 1) * size
      const buckets: Bucket[] = Array.from({ length: count }, (_, i) => ({
        time: start + i * size,
        allow: 0,
        deny: 0,
        needs_approval: 0,
        latency: 0,
      }))
      for (const l of logs) {
        const bucket = buckets[Math.floor((Date.parse(l.createdAt) - start) / size)]
        if (bucket) {
          bucket[l.decision as Verdict]++
          bucket.latency += l.latencyMs
        }
      }
      return buckets
    },
    check: async (id, tool, args) => {
      const agent = agents.find((a) => a.id === id)
      if (!agent) throw Error('Agent not found')
      engine ??= await loadPolicy(await (await fetch(wasm)).arrayBuffer())
      const input = { tool, role: agent.role, args }
      const before = performance.now()
      const suspended = agent.status === 'suspended'
      const decision = suspended
        ? 'deny'
        : engine.evaluate(input, 'agentguard/allow')[0]?.result
          ? 'allow'
          : engine.evaluate(input, 'agentguard/needs_approval')[0]?.result
            ? 'needs_approval'
            : 'deny'
      const latencyMs = Math.round(performance.now() - before)
      const approvalId = record(agent, tool, decision, latencyMs, Date.now(), JSON.stringify(args))
      return {
        decision,
        latencyMs,
        approvalId,
        reason: suspended ? 'Agent is suspended' : undefined,
      }
    },
  }
}
