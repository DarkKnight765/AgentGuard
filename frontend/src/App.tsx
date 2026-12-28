import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import { Landing } from './pages/Landing'
const Workspace = lazy(() => import('./Workspace'))
export default function App() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    const section = document.getElementById(hash.slice(1))
    if (section) section.scrollIntoView()
    else window.scrollTo(0, 0)
    document.title =
      pathname === '/'
        ? 'AgentGuard · AI agent permissions'
        : (pathname.startsWith('/demo') ? 'Demo' : 'Console') + ' · AgentGuard'
  }, [pathname, hash])
  return (
    <Suspense
      fallback={
        <div className="centered" role="status">
          <LoaderCircle className="animate-spin" />
          Opening workspace…
        </div>
      }
    >
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/demo/*" element={<Workspace key="demo" demo />} />
        <Route path="/*" element={<Workspace key="live" demo={false} />} />
      </Routes>
    </Suspense>
  )
}
