import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Search, ChevronRight } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'
import { Avatar, Empty, Failed, Heading, Loading, Status, useAgents } from '../components/Common'
import { useWorkspace } from '../lib/workspace'
import { RegisterAgent } from '../components/RegisterAgent'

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
      {adding && <RegisterAgent close={() => toggle(false)} />}
    </>
  )
}
