import { createContext, useContext } from 'react'
import { agentsApi, approvalsApi, auditApi, gatewayApi, policiesApi } from './api'
import type { Agent, Approval, AuditResponse, Bucket, Filters, Period, Policy } from './api'
export type NewAgent = Pick<Agent, 'name' | 'owner' | 'role'>
export type Choice = 'approve' | 'deny'
export type Verdict = 'allow' | 'deny' | 'needs_approval'
export type Check = { decision: Verdict; latencyMs: number; reason?: string; approvalId?: string }
export interface Services {
  agents: () => Promise<Agent[]>
  create: (data: NewAgent) => Promise<Agent>
  update: (id: string, data: { role?: string; status?: string }) => Promise<Agent>
  policy: (id: string) => Promise<Policy>
  approvals: (status?: string) => Promise<Approval[]>
  decide: (id: string, choice: Choice) => Promise<Approval>
  audit: (filters: Filters) => Promise<AuditResponse>
  summary: (period: Period) => Promise<Bucket[]>
  check: (keyOrId: string, tool: string, args: Record<string, string>) => Promise<Check>
}
export const live: Services = {
  agents: agentsApi.list,
  create: agentsApi.create,
  update: agentsApi.update,
  policy: policiesApi.get,
  approvals: approvalsApi.list,
  decide: approvalsApi.decide,
  audit: auditApi.list,
  summary: auditApi.summary,
  check: gatewayApi.check,
}
export const Context = createContext<{ api: Services; demo: boolean; base: string }>({
  api: live,
  demo: false,
  base: '',
})
export const useWorkspace = () => useContext(Context)
export const toolOptions = [
  'deploy_production',
  'read_repository',
  'write_repository',
  'delete_repository',
  'get_metrics',
]
export const prettyTime = (d: string) =>
  new Date(d).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
export function since(d: string) {
  const seconds = Math.max(0, (Date.now() - Date.parse(d)) / 1000)
  if (seconds < 60) return 'Just now'
  if (seconds < 3600) return Math.floor(seconds / 60) + 'm ago'
  if (seconds < 86400) return Math.floor(seconds / 3600) + 'h ago'
  return Math.floor(seconds / 86400) + 'd ago'
}
