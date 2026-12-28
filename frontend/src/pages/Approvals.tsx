import { useEffect, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ChevronRight, Check, X, Clock3 } from 'lucide-react'
import {
  Avatar,
  Drawer,
  Empty,
  Failed,
  Heading,
  Loading,
  Status,
  useRefresh,
} from '../components/Common'
import { Button } from '../components/ui/button'
import type { Approval } from '../lib/api'
import { prettyTime, useWorkspace, type Choice } from '../lib/workspace'
import { EventFields } from '../components/EventFields'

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
