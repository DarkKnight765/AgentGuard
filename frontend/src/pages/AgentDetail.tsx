import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeft, Pause, Play, FlaskConical } from 'lucide-react'
import { Button } from '../components/ui/button'
import {
  Drawer,
  Empty,
  Failed,
  Heading,
  Loading,
  Status,
  useAgents,
  useRefresh,
} from '../components/Common'
import { Events } from './Events'
import { prettyTime, useWorkspace } from '../lib/workspace'

export function AgentDetail() {
  const { id } = useParams()
  const { api, base, demo } = useWorkspace()
  const agents = useAgents()
  const agent = agents.data?.find((a) => a.id === id)
  const refresh = useRefresh()
  const [pending, confirm] = useState<{ role?: string; status?: string }>()
  const update = useMutation({
    mutationFn: () => api.update(id!, pending!),
    onSuccess: () => {
      confirm(undefined)
      refresh()
    },
  })
  const policy = useQuery({
    queryKey: ['data', 'policy', id],
    queryFn: () => api.policy(id!),
    enabled: !!agent,
  })
  if (agents.isPending) return <Loading />
  if (agents.isError) return <Failed retry={agents.refetch} />
  if (!agent)
    return (
      <Empty>
        Agent unavailable.{' '}
        <Link to={base + '/agents'} className="text-link">
          Back to agents
        </Link>
      </Empty>
    )
  const active = agent.status === 'active'
  const action = active ? 'Suspend agent' : 'Resume agent'
  return (
    <>
      <Link to={base + '/agents'} className="text-link">
        <ArrowLeft size={16} />
        Agents
      </Link>
      <Heading
        title={agent.name}
        subtitle={'Owned by ' + agent.owner + ' · Registered ' + prettyTime(agent.createdAt)}
      >
        <div className="flex flex-wrap items-center gap-3">
          <Status value={agent.status} />
          <Button
            variant="outline"
            onClick={() => {
              update.reset()
              confirm({ status: active ? 'suspended' : 'active' })
            }}
          >
            {active ? <Pause /> : <Play />}
            {action}
          </Button>
        </div>
      </Heading>
      <section className="panel padded permission">
        <div>
          <h2>Access role</h2>
          <p className="capitalize">{agent.role}</p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            update.reset()
            confirm({ role: agent.role === 'reader' ? 'deployer' : 'reader' })
          }}
        >
          Change role
        </Button>
        <Button asChild>
          <Link to={base + '/check?agent=' + agent.id}>
            <FlaskConical />
            Test policy
          </Link>
        </Button>
      </section>
      <details className="panel padded">
        <summary>Rego policy {policy.data ? '· v' + policy.data.version : ''}</summary>
        <p>Read-only policy source. The gateway evaluates the shared compiled policy.</p>
        {policy.isError ? (
          <Failed retry={policy.refetch} />
        ) : (
          <pre className="code-block">{policy.data?.regoSource || 'Loading…'}</pre>
        )}
      </details>
      <Events key={id} compact agentId={id} />
      {pending && (
        <Drawer
          locked={update.isPending}
          close={() => confirm(undefined)}
          title={pending.role ? 'Change role' : action}
          description={
            demo
              ? 'This change affects the sample workspace only.'
              : 'This changes access for a live agent.'
          }
        >
          <h3 className="break-words font-semibold">{agent.name}</h3>
          <p className="text-sm text-muted-foreground">
            {pending.role
              ? 'Switch from ' +
                agent.role +
                ' to ' +
                pending.role +
                '? Only deployers can request production deployments.'
              : active
                ? 'This will block every tool call from this agent until you resume it.'
                : 'This will restore access according to the assigned role.'}
          </p>
          {update.isError && <p className="error">Update failed. Refresh and try again.</p>}
          <Button disabled={update.isPending} onClick={() => update.mutate()}>
            {pending.role
              ? 'Confirm role change'
              : active
                ? 'Confirm suspension'
                : 'Confirm resume'}
          </Button>
        </Drawer>
      )}
    </>
  )
}
