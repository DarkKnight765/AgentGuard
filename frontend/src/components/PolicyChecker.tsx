import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { ArrowRight, Play } from 'lucide-react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Status, useAgents, useRefresh } from './Common'
import type { Agent } from '../lib/api'
import { toolOptions, useWorkspace } from '../lib/workspace'

export function PolicyChecker({ registered }: { registered?: Agent }) {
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
