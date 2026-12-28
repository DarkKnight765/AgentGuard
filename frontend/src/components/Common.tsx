import type { ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, Bot, LoaderCircle, Inbox } from 'lucide-react'
import { Button } from './ui/button'
import { Sheet, SheetContent, SheetTitle, SheetDescription } from './ui/sheet'
import { useWorkspace } from '../lib/workspace'

export function useAgents() {
  const { api } = useWorkspace()
  return useQuery({ queryKey: ['data', 'agents'], queryFn: api.agents })
}
export function useRefresh() {
  const cache = useQueryClient()
  return () => void cache.invalidateQueries({ queryKey: ['data'] })
}
export function Loading() {
  return (
    <div role="status" className="empty">
      <LoaderCircle className="animate-spin" />
      Loading…
    </div>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Inbox />
      {children}
    </div>
  )
}
export function Failed({ retry }: { retry: () => unknown }) {
  return (
    <div role="alert" className="empty">
      <AlertCircle />
      Could not load this data.
      <Button variant="outline" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  )
}
export function Heading({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children?: ReactNode
}) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {children}
    </div>
  )
}
export function Status({ value }: { value: string }) {
  const words: Record<string, string> = {
    allow: 'Allowed',
    deny: 'Denied',
    needs_approval: 'Needs approval',
    pending: 'Pending',
    expired: 'Expired',
    approved: 'Approved',
    denied: 'Denied',
    active: 'Active',
    suspended: 'Suspended',
  }
  return <span className={'status ' + value}>{words[value] || value}</span>
}
export function Avatar({ name }: { name: string }) {
  return (
    <span
      className={'avatar color-' + (Array.from(name).reduce((n, c) => n + c.charCodeAt(0), 0) % 5)}
    >
      <Bot size={18} />
    </span>
  )
}
export function Drawer({
  title,
  description,
  close,
  children,
  locked = false,
}: {
  title: string
  description: string
  close: () => void
  children: ReactNode
  locked?: boolean
}) {
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !locked) close()
      }}
    >
      <SheetContent
        className="p-6 sm:p-8 w-full sm:max-w-lg overflow-y-auto"
        showCloseButton={!locked}
      >
        <SheetTitle className="pr-5 text-xl break-words">{title}</SheetTitle>
        <SheetDescription>{description}</SheetDescription>
        {children}
      </SheetContent>
    </Sheet>
  )
}
