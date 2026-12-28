import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App'
declare const __REVISION__: string
document.documentElement.dataset.revision = __REVISION__
try {
  document.documentElement.classList.toggle('dark', localStorage.getItem('guard-theme') === 'dark')
} catch {}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
