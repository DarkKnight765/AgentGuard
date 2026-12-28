import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import {
  Avatar,
  Drawer,
  Empty,
  Failed,
  Heading,
  Loading,
  Status,
  useAgents,
} from '../components/Common'
import { Input } from '../components/ui/input'
import type { AuditLog } from '../lib/api'
import { prettyTime, since, useWorkspace } from '../lib/workspace'
import { EventFields } from '../components/EventFields'

export function Events({ agentId, compact = false }: { agentId?: string; compact?: boolean }) {
  const { api, base } = useWorkspace()
  const agents = useAgents()
  const [agent, choose] = useState(agentId || '')
  const [decision, select] = useState('')
  const [search, setSearch] = useState('')
  const [tool, apply] = useState('')
  const [page, go] = useState(1)
  const [row, inspect] = useState<AuditLog>()
  useEffect(() => {
    if (search.trim() === tool) return
    const timer = setTimeout(() => {
      apply(search.trim())
      go(1)
    }, 250)
    return () => clearTimeout(timer)
  }, [search, tool])
  const params = {
    page,
    agentId: agent || undefined,
    decision: decision || undefined,
    tool: tool || undefined,
  }
  const query = useQuery({ queryKey: ['data', 'audit', params], queryFn: () => api.audit(params) })
  const pagination = query.data?.pagination
  const logs = query.data?.data || []
  const visible = compact ? logs.slice(0, 5) : logs
  const selected = logs.find((l) => l.id === row?.id) || row
  return (
    <section className="panel events">
      {compact ? (
        <div className="section-title">
          <h2>Recent activity</h2>
          <Link
            className="text-link"
            to={base + '/activity' + (agentId ? '?agent=' + agentId : '')}
          >
            View all <ArrowRight size={15} />
          </Link>
        </div>
      ) : (
        <div className="filter-row">
          <label className="search">
            <Search size={16} />
            <Input
              aria-label="Search tools"
              type="search"
              maxLength={200}
              placeholder="Search tool calls"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter agent"
            value={agent}
            onChange={(e) => {
              choose(e.target.value)
              go(1)
            }}
          >
            <option value="">All agents</option>
            {agents.data?.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter decision"
            value={decision}
            onChange={(e) => {
              select(e.target.value)
              go(1)
            }}
          >
            <option value="">All decisions</option>
            <option value="allow">Allowed</option>
            <option value="deny">Denied</option>
            <option value="needs_approval">Needs approval</option>
          </select>
        </div>
      )}
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <Failed retry={query.refetch} />
      ) : (
        <>
          <div className="event-row labels">
            <span>Agent</span>
            <span>Tool call</span>
            <span>Decision</span>
            <span>Latency</span>
            <span>Time</span>
          </div>
          {visible.map((log) => {
            const name = log.agent?.name || log.agentId
            return (
              <button key={log.id} className="event-row" onClick={() => inspect(log)}>
                <span className="inline-flex gap-2.5 items-center min-w-0">
                  <Avatar name={name} />
                  <strong className="truncate">{name}</strong>
                </span>
                <code className="truncate">{log.tool}</code>
                <span>
                  <Status value={log.decision} />
                </span>
                <span>{log.latencyMs} ms</span>
                <span title={new Date(log.createdAt).toLocaleString()}>
                  {compact ? since(log.createdAt) : prettyTime(log.createdAt)}
                </span>
                <ChevronRight size={15} />
              </button>
            )
          })}
          {!visible.length && (
            <Empty>
              {tool || decision || agent
                ? 'No events match these filters.'
                : 'No tool calls recorded yet.'}
            </Empty>
          )}
          {!compact && pagination && (
            <div className="pagination">
              <span>{pagination.total.toLocaleString()} events</span>
              <button
                className="icon-button ml-auto"
                disabled={page <= 1}
                onClick={() => go(page - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft size={17} />
              </button>{' '}
              Page {page} of {Math.max(1, pagination.totalPages)}
              <button
                className="icon-button"
                disabled={page >= pagination.totalPages}
                onClick={() => go(page + 1)}
                aria-label="Next page"
              >
                <ChevronRight size={17} />
              </button>
            </div>
          )}
        </>
      )}
      {selected && (
        <Drawer
          title="Decision details"
          description={'Event ' + selected.id}
          close={() => inspect(undefined)}
        >
          <EventFields row={selected} />
          {selected.approval && (
            <div className="flex justify-between items-center">
              <Status value={selected.approval.status} />
              <Link
                className="text-link"
                to={base + '/approvals?status=' + selected.approval.status}
              >
                View approvals <ArrowRight size={14} />
              </Link>
            </div>
          )}
        </Drawer>
      )}
    </section>
  )
}

export function Activity() {
  return (
    <>
      <Heading
        title="Audit log"
        subtitle="Inspect tool calls and their original policy decisions."
      />
      <Events agentId={new URLSearchParams(location.search).get('agent') || undefined} />
    </>
  )
}
