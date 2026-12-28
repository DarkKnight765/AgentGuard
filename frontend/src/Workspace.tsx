import { lazy, Suspense, useEffect, useState } from 'react'
import { Routes, Route, Link, NavLink, useLocation, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query'
import { io } from 'socket.io-client'
import { isAxiosError } from 'axios'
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
  LoaderCircle,
} from 'lucide-react'
import { Brand, Theme, source } from './components/Brand'
import { Sheet, SheetContent, SheetTitle } from './components/ui/sheet'
import { Button } from './components/ui/button'
import { Context, useWorkspace } from './lib/workspace'
import { authApi, sessionToken, clearToken } from './lib/api'
import { Login } from './pages/Login'
import { Agents, AgentDetail, Playground } from './pages/Agents'
import { Approvals, Activity } from './pages/Events'
import { Loading } from './components/Common'
import './console.css'
const Overview = lazy(() => import('./pages/Overview'))
const Demo = lazy(async () => {
  const { createDemo } = await import('./lib/demo')
  return {
    default: function Sample() {
      const [api] = useState(createDemo)
      return (
        <Context.Provider value={{ api, demo: true, base: '/demo' }}>
          <Console name="Demo user" />
        </Context.Provider>
      )
    },
  }
})

export default function Workspace({ demo }: { demo: boolean }) {
  const [cache] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: demo ? Infinity : 15000,
            retry: false,
            refetchInterval: demo ? false : 60000,
          },
          mutations: { retry: false },
        },
      }),
  )
  return <QueryClientProvider client={cache}>{demo ? <Demo /> : <Admin />}</QueryClientProvider>
}
function Admin() {
  const cache = useQueryClient()
  const session = useQuery<{ user: { email: string; name?: string } } | null>({
    queryKey: ['session'],
    queryFn: async () => {
      try {
        return await authApi.me()
      } catch (error) {
        if (isAxiosError(error) && [401, 403].includes(error.response?.status || 0)) {
          clearToken()
          return null
        }
        throw error
      }
    },
    refetchInterval: false,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  })
  useEffect(() => {
    function expire() {
      cache.setQueryData(['session'], null)
      cache.removeQueries({ queryKey: ['data'] })
    }
    window.addEventListener('guard-session-ended', expire)
    return () => window.removeEventListener('guard-session-ended', expire)
  }, [cache])
  if (session.isPending || session.isError)
    return (
      <div className="centered">
        <Brand />
        {session.isPending ? (
          <>
            <LoaderCircle className="animate-spin" />
            Connecting to the admin service…
          </>
        ) : (
          <>
            The service is unavailable.<Button onClick={() => session.refetch()}>Try again</Button>
          </>
        )}
        <Link className="text-link" to="/demo">
          Open demo
        </Link>
      </div>
    )
  if (!session.data) return <Login ready={() => void session.refetch()} />
  return <Console name={session.data.user.name || session.data.user.email} />
}

const menu = [
  ['overview', 'Overview', LayoutDashboard],
  ['agents', 'Agents', Bot],
  ['approvals', 'Approvals', Inbox],
  ['activity', 'Audit log', History],
  ['check', 'Policy playground', FlaskConical],
] as const
function Console({ name }: { name: string }) {
  const { api, demo, base } = useWorkspace()
  const cache = useQueryClient()
  const { pathname } = useLocation()
  const [connected, setConnected] = useState(false)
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
  useEffect(() => {
    if (demo) return
    const socket = io(import.meta.env.VITE_API_URL?.replace(/\/+$/, '') || window.location.origin, {
      transports: ['websocket', 'polling'],
      auth: (done) => done({ token: sessionToken() }),
      withCredentials: true,
    })
    let timer: number | undefined
    function refresh() {
      if (timer != null) return
      timer = window.setTimeout(() => {
        timer = undefined
        void cache.invalidateQueries({ queryKey: ['data'] })
      }, 400)
    }
    socket.on('connect', () => {
      setConnected(true)
      refresh()
    })
    socket.on('disconnect', () => setConnected(false))
    for (const key of ['audit:new', 'approval:new', 'approval:resolved', 'agent:status'])
      socket.on(key, refresh)
    return () => {
      clearTimeout(timer)
      socket.disconnect()
    }
  }, [cache, demo])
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
