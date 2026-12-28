import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowRight, ChevronLeft, ChevronRight, Search, Check, X, Clock3 } from 'lucide-react'
import {
  Avatar,
  Drawer,
  Empty,
  Failed,
  Heading,
  Loading,
  Status,
  useAgents,
  useRefresh,
} from '../components/Common'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'
import type { Approval, AuditLog } from '../lib/api'
import { prettyTime, since, useWorkspace, type Choice } from '../lib/workspace'
function EventFields({ row }: { row: AuditLog }) {
  const { base } = useWorkspace()
  let args = row.argsSummary
  try {
    args = JSON.stringify(JSON.parse(args), null, 2)
  } catch {
    /* Older entries may contain a truncated preview. */
  }
  return (
    <>
      <dl className="fields">
        <div>
          <dt>Agent</dt>
          <dd>
            <Link className="text-link" to={base + '/agents/' + row.agentId}>
              {row.agent?.name || row.agentId} <ArrowRight size={14} />
            </Link>
          </dd>
        </div>
        <div>
          <dt>Tool</dt>
          <dd>
            <code>{row.tool}</code>
          </dd>
        </div>
        <div>
          <dt>Decision</dt>
          <dd>
            <Status value={row.decision} />
          </dd>
        </div>
        <div>
          <dt>Latency</dt>
          <dd>{row.latencyMs} ms</dd>
        </div>
        <div>
          <dt>Requested</dt>
          <dd>{new Date(row.createdAt).toLocaleString()}</dd>
        </div>
      </dl>
      <h3 className="text-sm font-medium">Arguments preview</h3>
      <pre className="code-block">{args || '{}'}</pre>
      {row.argsSummary?.length >= 500 && (
        <p className="error">This preview may be truncated at 500 characters.</p>
      )}
    </>
  )
}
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
export function Approvals() {
  const { api, demo } = useWorkspace()
  const refresh = useRefresh()
  const initial = new URLSearchParams(location.search).get('status')
  const [status, select] = useState(
    initial === 'approved' || initial === 'denied' || initial === 'expired' ? initial : 'pending',
  )
  const [detail, open] = useState<Approval>()
  const [notice, notify] = useState('')
  const query = useQuery({
    queryKey: ['data', 'approvals', status],
    queryFn: () => api.approvals(status),
  })
  const [target, locate] = useState(() => new URLSearchParams(location.search).get('request'))
  useEffect(() => {
    if (target && query.data) {
      open(query.data.find((r) => r.id === target))
      locate(null)
    }
  }, [query.data, target])
  const decide = useMutation({
    mutationFn: (choice: Choice) => api.decide(detail!.id, choice),
    onSuccess: (r) => {
      notify('Request ' + r.status + '.')
      open(undefined)
    },
    onSettled: refresh,
  })
  const current = query.data?.find((a) => a.id === detail?.id)
  return (
    <>
      <Heading title="Approvals" subtitle="Review requests that require human authorization." />
      <section className="panel">
        <div className="segments" aria-label="Approval status">
          {(demo
            ? ['pending', 'approved', 'denied']
            : ['pending', 'approved', 'denied', 'expired']
          ).map((s) => (
            <button
              key={s}
              aria-pressed={status === s}
              onClick={() => {
                select(s)
                notify('')
              }}
            >
              {s}
            </button>
          ))}
        </div>
        {notice && (
          <p role="status" className="notice">
            {notice}
          </p>
        )}
        {query.isPending ? (
          <Loading />
        ) : query.isError ? (
          <Failed retry={query.refetch} />
        ) : query.data.length ? (
          query.data.map((item) => (
            <button
              key={item.id}
              className="approval-row"
              onClick={() => {
                decide.reset()
                open(item)
              }}
            >
              <Avatar name={item.auditLog.agent.name} />
              <span className="min-w-0">
                <strong>{item.auditLog.agent.name}</strong>
                <code className="truncate block">{item.auditLog.tool}</code>
              </span>
              <span className="time">
                <Clock3 size={14} />
                {prettyTime(item.createdAt)}
              </span>
              <Status value={item.status} />
              <ChevronRight size={16} />
            </button>
          ))
        ) : (
          <Empty>No {status} requests.</Empty>
        )}
      </section>
      {detail && (
        <Drawer
          locked={decide.isPending}
          title="Review request"
          description={
            demo
              ? 'Demo decisions stay in this tab. No tool will run.'
              : 'Approval lets the requesting client run this action once before the deadline.'
          }
          close={() => open(undefined)}
        >
          <EventFields row={detail.auditLog} />
          {detail.expiresAt && detail.status !== 'denied' && (
            <p>Claim deadline · {new Date(detail.expiresAt).toLocaleString()}</p>
          )}
          {current?.claimedAt && (
            <p>Claimed by the agent · {new Date(current.claimedAt).toLocaleString()}</p>
          )}
          {detail.status === 'expired' ? (
            <p>The agent must submit a new request.</p>
          ) : detail.status === 'pending' ? (
            current ? (
              <div className="flex gap-3">
                <Button
                  className="flex-1"
                  disabled={decide.isPending}
                  onClick={() => decide.mutate('approve')}
                >
                  <Check />
                  Approve
                </Button>
                <Button
                  variant="outline"
                  className="flex-1"
                  disabled={decide.isPending}
                  onClick={() => decide.mutate('deny')}
                >
                  <X />
                  Deny
                </Button>
              </div>
            ) : (
              <p>This request is no longer pending.</p>
            )
          ) : (
            <p className="text-sm break-all">
              {detail.status === 'approved' ? 'Approved' : 'Denied'} by {detail.reviewedBy}{' '}
              {detail.reviewedAt && prettyTime(detail.reviewedAt)}
            </p>
          )}
          {decide.isError && (
            <p role="alert" className="error">
              Could not save this decision. Check the latest status before retrying.
            </p>
          )}
        </Drawer>
      )}
    </>
  )
}
