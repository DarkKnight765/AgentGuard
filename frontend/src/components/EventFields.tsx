import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Status } from './Common'
import type { AuditLog } from '../lib/api'
import { useWorkspace } from '../lib/workspace'

export function EventFields({ row }: { row: AuditLog }) {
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
