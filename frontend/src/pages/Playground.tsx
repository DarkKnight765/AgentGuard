import { ShieldCheck } from 'lucide-react'
import { Heading } from '../components/Common'
import { useWorkspace } from '../lib/workspace'
import { PolicyChecker } from '../components/PolicyChecker'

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
          <PolicyChecker />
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
