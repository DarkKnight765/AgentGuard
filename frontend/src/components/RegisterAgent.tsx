import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Copy, Check } from 'lucide-react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Drawer, useRefresh } from './Common'
import { useWorkspace, type NewAgent } from '../lib/workspace'
import { PolicyChecker } from './PolicyChecker'

export function RegisterAgent({ close }: { close: () => void }) {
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
          <PolicyChecker registered={created} />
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
