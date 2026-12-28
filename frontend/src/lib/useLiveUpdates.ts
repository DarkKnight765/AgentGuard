import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { io } from 'socket.io-client'
import { sessionToken } from './api'

// Invalidate once per burst. The query client's periodic refresh also covers disconnects.
export function useLiveUpdates(demo: boolean) {
  const cache = useQueryClient()
  const [connected, setConnected] = useState(false)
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
  return connected
}
