import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import {
  ArrowLeft,
  ArrowRight,
  Pause,
  Play,
  Plus,
  Copy,
  Check,
  Search,
  ShieldCheck,
  FlaskConical,
  ChevronRight,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'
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
import { Events } from './Events'
import type { Agent } from '../lib/api'
import { prettyTime, toolOptions, useWorkspace, type NewAgent } from '../lib/workspace'

function Checker({ registered }: { registered?: Agent }) {
  const { demo, api, base } = useWorkspace()
  const agents = useAgents()
  const refresh = useRefresh()
  const [params] = useSearchParams()
  const [id, setId] = useState(registered?.id || params.get('agent') || '')
  const [key, enter] = useState('')
  const [tool, choose] = useState('deploy_production')
  const [branch, setBranch] = useState('main')
  const [service, setService] = useState('checkout')
  const deploy = tool.trim() === 'deploy_production'
  const deletion = tool.trim() === 'delete_repository'
  const args: Record<string, string> = deploy
    ? { service, branch }
    : deletion
      ? { repository: 'sandbox' }
      : {}
  const agent = agents.data?.find((a) => a.id === id) || agents.data?.[0]
  const run = useMutation({
    mutationFn: () =>
      api.check(demo ? agent!.id : registered?.apiKey || key.trim(), tool.trim(), args),
    onSuccess: refresh,
    gcTime: 0,
  })
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        run.mutate()
      }}
    >
      <fieldset disabled={run.isPending} className="stack">
        {demo ? (
          <label>
            Agent
            <select
              value={agent?.id || ''}
              required
              onChange={(e) => {
                setId(e.target.value)
                run.reset()
              }}
              aria-label="Test agent"
            >
              {agents.data?.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {a.role}
                  {a.status === 'suspended' ? ' · suspended' : ''}
                </option>
              ))}
            </select>
          </label>
        ) : (
          !registered && (
            <label>
              Agent API key
              <Input
                type="password"
                autoComplete="off"
                required
                placeholder="Enter an agent key"
                value={key}
                onChange={(e) => {
                  enter(e.target.value)
                  run.reset()
                }}
              />
            </label>
          )
        )}
        <label>
          Tool name
          <Input
            list="policy-tools"
            value={tool}
            maxLength={200}
            required
            onChange={(e) => {
              choose(e.target.value)
              run.reset()
            }}
          />
        </label>
        <datalist id="policy-tools">
          {toolOptions.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <div className="flex flex-wrap gap-1.5">
          {toolOptions.slice(0, 3).map((t) => (
            <button
              className="choice"
              aria-pressed={tool === t}
              key={t}
              type="button"
              onClick={() => {
                choose(t)
                run.reset()
              }}
            >
              {t}
            </button>
          ))}
        </div>
        {deploy && (
          <div className="grid grid-cols-2 gap-3">
            <label>
              Service
              <select
                value={service}
                onChange={(e) => {
                  setService(e.target.value)
                  run.reset()
                }}
              >
                <option>checkout</option>
                <option>catalog</option>
              </select>
            </label>
            <label>
              Branch
              <select
                value={branch}
                onChange={(e) => {
                  setBranch(e.target.value)
                  run.reset()
                }}
              >
                <option>main</option>
                <option>feature</option>
              </select>
            </label>
          </div>
        )}
        {deletion && (
          <p>
            Target repository <code>sandbox</code>
          </p>
        )}
        <Button
          type="submit"
          disabled={!tool.trim() || (!demo && !registered && !key.trim()) || (demo && !agent)}
        >
          <Play /> {run.isPending ? 'Checking…' : 'Check policy'}
        </Button>
      </fieldset>
      {run.isError && (
        <p className="error" role="alert">
          Could not check this request.{' '}
          {demo ? 'Retry after refreshing.' : 'Check your agent key and connection.'}
        </p>
      )}
      {run.data && (
        <div className="result" role="status">
          <div className="flex justify-between items-center">
            <Status value={run.data.decision} />
            <code>{run.data.latencyMs} ms</code>
          </div>
          <p>
            {run.data.reason ||
              (run.data.decision === 'allow'
                ? 'This role can use the requested tool.'
                : run.data.decision === 'needs_approval'
                  ? 'The request is waiting for a human decision.'
                  : deploy && branch !== 'main'
                    ? 'Only the main branch can be submitted for deployment approval.'
                    : 'The policy does not permit this request for this role.')}
          </p>
          {!registered && (
            <Link
              className="text-link"
              to={
                base +
                (run.data.decision === 'needs_approval'
                  ? '/approvals?request=' + (run.data.approvalId || '')
                  : '/activity')
              }
            >
              {run.data.decision === 'needs_approval' ? 'Review request' : 'Open audit log'}{' '}
              <ArrowRight size={15} />
            </Link>
          )}
        </div>
      )}
    </form>
  )
}
export function Playground() {
  const { demo } = useWorkspace()
  return (
    <>
      <Heading
        title="Policy playground"
        subtitle="Check a permission without executing the tool."
      />
      <div className="playground">
        <section className="panel padded">
          <h2>Test a tool call</h2>
          <p>
            {demo
              ? 'This demo runs the compiled policy in your browser. Checks update the sample audit log and approval queue.'
              : 'This sends a real check to the gateway. It creates an audit event and may add an approval request.'}
          </p>
          <Checker />
        </section>
        <section className="panel padded">
          <ShieldCheck className="text-primary" />
          <h2>Base policy</h2>
          <dl className="guide">
            {[
              [
                'Read operations',
                'Both roles can use listed tools such as read_repository and get_metrics. Other names are denied.',
              ],
              [
                'Production deploys',
                'Deployers can request approval for checkout or catalog from main. Try feature to see a denial.',
              ],
              [
                'Repository deletion',
                'Both roles can request approval to delete the sandbox repository only.',
              ],
              [
                'Default behavior',
                'Other tools are denied. Suspended agents are denied on every call.',
              ],
            ].map(([name, body]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{body}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </>
  )
}
function Register({ close }: { close: () => void }) {
  const { api, demo } = useWorkspace()
  const refresh = useRefresh()
  const [copied, setCopied] = useState('')
  const [values, set] = useState<NewAgent>({ name: '', owner: '', role: 'reader' })
  const create = useMutation({
    mutationFn: () =>
      api.create({ ...values, name: values.name.trim(), owner: values.owner.trim() }),
    onSuccess: refresh,
    gcTime: 0,
  })
  const created = create.data
  return (
    <Drawer
      title={created ? 'Agent registered' : 'Register agent'}
      description={
        demo
          ? 'Sample agents exist only in this tab.'
          : created
            ? 'Save this key now. You can only see it once.'
            : 'Choose the least privilege needed for your agent.'
      }
      locked={create.isPending || !!created?.apiKey}
      close={close}
    >
      {created ? (
        <div className="stack">
          <h3 className="break-words">{created.name}</h3>
          {created.apiKey && (
            <div>
              <code className="code-block">{created.apiKey}</code>
              <button
                type="button"
                className="text-link mt-2"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(created.apiKey!)
                    setCopied('Copied')
                  } catch {
                    setCopied('Select and copy the key manually')
                  }
                }}
              >
                {copied === 'Copied' ? <Check size={15} /> : <Copy size={15} />}
                {copied || 'Copy key'}
              </button>
            </div>
          )}
          <p className="text-sm text-muted-foreground">
            Optional check. This records a request and may create an approval. No tool will run.
          </p>
          <Checker registered={created} />
          <Button variant="outline" onClick={close}>
            {demo ? 'Done' : 'I saved my key'}
          </Button>
        </div>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            create.mutate()
          }}
        >
          <label>
            Agent name
            <Input
              placeholder="Release Pilot"
              maxLength={100}
              required
              value={values.name}
              onChange={(e) => set({ ...values, name: e.target.value })}
            />
          </label>
          <label>
            Owner
            <Input
              placeholder="Platform team"
              required
              maxLength={100}
              value={values.owner}
              onChange={(e) => set({ ...values, owner: e.target.value })}
            />
          </label>
          <label>
            Role
            <select value={values.role} onChange={(e) => set({ ...values, role: e.target.value })}>
              <option value="reader">Reader</option>
              <option value="deployer">Deployer</option>
            </select>
          </label>
          {create.isError && (
            <p className="error">Registration failed. Check your connection and try again.</p>
          )}
          <Button
            type="submit"
            disabled={create.isPending || !values.name.trim() || !values.owner.trim()}
          >
            {create.isPending ? 'Registering…' : 'Create agent'}
          </Button>
        </form>
      )}
    </Drawer>
  )
}
export function Agents() {
  const agents = useAgents()
  const { base } = useWorkspace()
  const [search, filter] = useState('')
  const [status, select] = useState('')
  const [adding, toggle] = useState(false)
  const visible =
    agents.data?.filter(
      (a) =>
        (!status || status === a.status) &&
        [a.name, a.owner, a.role].join(' ').toLowerCase().includes(search.toLowerCase().trim()),
    ) || []
  return (
    <>
      <Heading title="Agents" subtitle="Manage owners, roles and access to the gateway.">
        <Button onClick={() => toggle(true)}>
          <Plus />
          Register agent
        </Button>
      </Heading>
      <section className="panel">
        <div className="filter-row">
          <label className="search">
            <Search size={16} />
            <Input
              aria-label="Search agents"
              type="search"
              placeholder="Search name, role or owner"
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter status"
            value={status}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
        {agents.isPending ? (
          <Loading />
        ) : agents.isError ? (
          <Failed retry={agents.refetch} />
        ) : (
          <>
            <div className="agent-row labels">
              <span>Agent</span>
              <span>Owner</span>
              <span>Role</span>
              <span>Status</span>
            </div>
            {visible.map((a) => (
              <Link to={base + '/agents/' + a.id} className="agent-row" key={a.id}>
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={a.name} />
                  <strong className="truncate">{a.name}</strong>
                </div>
                <span className="truncate">{a.owner}</span>
                <span className="capitalize">{a.role}</span>
                <span>
                  <Status value={a.status} />
                </span>
                <ChevronRight size={16} />
              </Link>
            ))}
            {!visible.length && (
              <Empty>
                {agents.data.length
                  ? 'No agents match your filters.'
                  : 'Register an agent to start checking calls.'}
              </Empty>
            )}
          </>
        )}
      </section>
      {adding && <Register close={() => toggle(false)} />}
    </>
  )
}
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
