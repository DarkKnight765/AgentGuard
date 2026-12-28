import axios from 'axios'

const baseUrl = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL.replace(/\/+$/, '')}/api`
  : '/api'

const api = axios.create({
  baseURL: baseUrl,
  withCredentials: true,
  timeout: 60000,
})

// Attach JWT token from localStorage if available (essential for cross-domain deployments)
api.interceptors.request.use((config) => {
  const token = sessionToken()
  if (token && !config.url?.startsWith('/gateway/')) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export function sessionToken() {
  try {
    return localStorage.getItem('agentguard_token')
  } catch {
    return null
  }
}
export function clearToken() {
  try {
    localStorage.removeItem('agentguard_token')
  } catch {
    /* cookies may still be enabled */
  }
}
api.interceptors.response.use(
  (r) => r,
  (err) => {
    const url = err.config?.url || ''
    if (err.response?.status === 401 && !url.startsWith('/auth/') && !url.startsWith('/gateway/')) {
      clearToken()
      window.dispatchEvent(new Event('guard-session-ended'))
    }
    return Promise.reject(err)
  },
)

export const authApi = {
  googleLogin: async (credential: string) => {
    const res = await api.post('/auth/google/callback', { credential })
    if (res.data?.token) {
      try {
        localStorage.setItem('agentguard_token', res.data.token)
      } catch {
        /* use session cookie */
      }
    }
    return res.data
  },
  logout: async () => {
    clearToken()
    const res = await api.post('/auth/logout')
    return res.data
  },
  me: async () => {
    const res = await api.get('/auth/me')
    return res.data
  },
}

// ─── Agents ───────────────────────────────────────────────────

export interface Agent {
  id: string
  name: string
  owner: string
  role: string
  status: string
  createdAt: string
  apiKey?: string
}

export const agentsApi = {
  list: () => api.get<Agent[]>('/agents').then((r) => r.data),
  get: (id: string) => api.get<Agent>(`/agents/${id}`).then((r) => r.data),
  create: (data: { name: string; owner: string; role: string }) =>
    api.post<Agent & { apiKey: string }>('/agents', data).then((r) => r.data),
  update: (id: string, data: { role?: string; status?: string }) =>
    api.patch<Agent>(`/agents/${id}`, data).then((r) => r.data),
  delete: (id: string) => api.delete(`/agents/${id}`),
}

// ─── Gateway ──────────────────────────────────────────────────

export const gatewayApi = {
  check: (apiKey: string, tool: string, args?: Record<string, any>) =>
    api
      .post(
        '/gateway/check',
        { tool, args },
        {
          headers: { 'X-API-Key': apiKey },
        },
      )
      .then((r) => r.data),
}

// ─── Policies ─────────────────────────────────────────────────

export interface Policy {
  id: string
  regoSource: string
  version: number
  updatedAt: string
}

export const policiesApi = {
  get: (agentId: string) => api.get<Policy>(`/policies/${agentId}`).then((r) => r.data),
}

// ─── Approvals ────────────────────────────────────────────────

export interface Approval {
  id: string
  auditLogId: string
  status: string
  reviewedBy: string | null
  reviewedAt: string | null
  expiresAt?: string | null
  claimedAt?: string | null
  createdAt: string
  auditLog: AuditLog & { agent: { id: string; name: string; role: string } }
}

export const approvalsApi = {
  list: (status?: string) =>
    api.get<Approval[]>('/approvals', { params: status ? { status } : {} }).then((r) => r.data),
  decide: (id: string, decision: 'approve' | 'deny') =>
    api.post<Approval>(`/approvals/${id}/decide`, { decision }).then((r) => r.data),
}

// ─── Audit ────────────────────────────────────────────────────

export interface AuditLog {
  id: string
  agentId: string
  tool: string
  argsSummary: string
  decision: string
  latencyMs: number
  createdAt: string
  agent?: { id: string; name: string; role: string }
  approval?: { id: string; status: string } | null
}

export interface AuditResponse {
  data: AuditLog[]
  pagination: {
    page: number
    pageSize: number
    total: number
    totalPages: number
  }
}

export type Filters = { agentId?: string; decision?: string; tool?: string; page?: number }
export type Period = '24h' | '7d'
export type Bucket = {
  time: number
  allow: number
  deny: number
  needs_approval: number
  latency: number
}
export const auditApi = {
  summary: (period: Period) =>
    api.get<Bucket[]>('/audit/summary', { params: { period } }).then((r) => r.data),
  list: (params?: Filters) => api.get<AuditResponse>('/audit', { params }).then((r) => r.data),
}

export default api
