import { lazy, Suspense, useEffect, useState } from 'react'
import { Routes, Route, Link, NavLink, useLocation, Navigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  LayoutDashboard,
  Bot,
  Inbox,
  History,
  FlaskConical,
  LogOut,
  Menu,
  BookOpen,
  ArrowUpRight,
  ArrowLeft,
  RotateCcw,
} from 'lucide-react'
import { Brand, Theme, source } from './components/Brand'
import { Sheet, SheetContent, SheetTitle } from './components/ui/sheet'
import { useWorkspace } from './lib/workspace'
import { authApi } from './lib/api'
import { Agents } from './pages/Agents'
import { AgentDetail } from './pages/AgentDetail'
import { Playground } from './pages/Playground'
import { Approvals } from './pages/Approvals'
import { Activity } from './pages/Events'
import { Loading } from './components/Common'
import { useLiveUpdates } from './lib/useLiveUpdates'

const Overview = lazy(() => import('./pages/Overview'))

const menu = [
  ['overview', 'Overview', LayoutDashboard],
  ['agents', 'Agents', Bot],
  ['approvals', 'Approvals', Inbox],
  ['activity', 'Audit log', History],
  ['check', 'Policy playground', FlaskConical],
] as const
export function Console({ name }: { name: string }) {
  const { api, demo, base } = useWorkspace()
  const cache = useQueryClient()
  const { pathname } = useLocation()
  const connected = useLiveUpdates(demo)
  const [open, toggle] = useState(false)
  const [loggingOut, wait] = useState(false)
  const [failed, setFailed] = useState(false)
  const pending = useQuery({
    queryKey: ['data', 'approvals', 'pending'],
    queryFn: () => api.approvals('pending'),
  })
  useEffect(() => {
    toggle(false)
  }, [pathname])
  async function logout() {
    wait(true)
    try {
      await authApi.logout()
      cache.clear()
      window.location.replace('/')
    } catch {
      setFailed(true)
      wait(false)
    }
  }
  const page = menu.find(([path]) => pathname.startsWith(base + '/' + path))?.[1] || 'Overview'
  const sidebar = (
    <div className="side-inner">
      <Brand />
      <div className="side-title">Workspace</div>
      <nav aria-label="Workspace">
        {menu.map(([path, title, Icon]) => (
          <NavLink
            key={path}
            to={base + '/' + path}
            onClick={() => toggle(false)}
            className={({ isActive }) =>
              isActive || (path === 'overview' && page === 'Overview') ? 'selected' : ''
            }
          >
            <Icon />
            {title}
            {path === 'approvals' && !!pending.data?.length && <span>{pending.data.length}</span>}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto">
        <a className="manual" href={source + '#readme'} target="_blank" rel="noreferrer">
          <BookOpen />
          Documentation
          <ArrowUpRight className="ml-auto" />
        </a>
        <div className="account">
          <span>{name[0]?.toUpperCase()}</span>
          <div className="min-w-0">
            <strong className="block truncate">{name}</strong>
            <small>{demo ? 'Sample workspace' : 'Administrator'}</small>
          </div>
          {demo ? (
            <Link className="icon-button ml-auto" to="/" aria-label="Exit demo">
              <LogOut size={16} />
            </Link>
          ) : (
            <button
              className="icon-button ml-auto"
              onClick={logout}
              disabled={loggingOut}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={16} />
            </button>
          )}
        </div>
        {failed && <p className="error">Sign-out failed. Retry when online.</p>}
      </div>
    </div>
  )
  return (
    <div className="workspace">
      <aside>{sidebar}</aside>
      <Sheet open={open} onOpenChange={toggle}>
        <SheetContent side="left" className="w-72 p-0" aria-describedby={undefined}>
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          {sidebar}
        </SheetContent>
      </Sheet>
      <div className="min-w-0">
        <header className="bar">
          <button className="lg:hidden" aria-label="Open navigation" onClick={() => toggle(true)}>
            <Menu size={20} />
          </button>
          <span className="hidden sm:inline">Workspace</span>
          <span className="hidden sm:inline opacity-50">/</span>
          <strong>{page}</strong>
          <div className="ml-auto flex items-center gap-3">
            {demo ? (
              <>
                <span className="sample">Demo data</span>
                <Link to="/" className="hidden sm:flex gap-2 items-center">
                  <ArrowLeft size={14} />
                  Exit demo
                </Link>
              </>
            ) : (
              <>
                <span className={connected ? 'online' : 'offline'}>
                  {connected ? 'Live' : 'Polling'}
                </span>
                <button
                  className="icon-button"
                  title="Refresh data"
                  aria-label="Refresh data"
                  onClick={() => cache.invalidateQueries({ queryKey: ['data'] })}
                >
                  <RotateCcw size={16} />
                </button>
              </>
            )}
            <Theme />
          </div>
        </header>
        <main className="content">
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route index element={<Overview />} />
              <Route path="overview" element={<Overview />} />
              <Route path="agents" element={<Agents />} />
              <Route path="agents/:id" element={<AgentDetail />} />
              <Route path="approvals" element={<Approvals />} />
              <Route path="activity" element={<Activity />} />
              <Route path="check" element={<Playground />} />
              <Route path="*" element={<Navigate replace to={base + '/overview'} />} />
            </Routes>
          </Suspense>
        </main>
      </div>
    </div>
  )
}
