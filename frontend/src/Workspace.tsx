import { lazy, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { LoaderCircle } from 'lucide-react'
import { Brand } from './components/Brand'
import { Button } from './components/ui/button'
import { Context } from './lib/workspace'
import { authApi, clearToken } from './lib/api'
import { Login } from './pages/Login'
import { Console } from './Console'

import './console.css'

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
