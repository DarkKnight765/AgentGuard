import { Sun, Moon } from 'lucide-react'
import { Link } from 'react-router-dom'
export const source = 'https://github.com/DarkKnight765/AgentGuard'
export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="AgentGuard home">
      <img src="/favicon.svg" alt="" />
      AgentGuard
    </Link>
  )
}
export function Theme() {
  return (
    <button
      className="icon-button"
      type="button"
      aria-label="Toggle color theme"
      title="Toggle color theme"
      onClick={() => {
        const dark = document.documentElement.classList.toggle('dark')
        try {
          localStorage.setItem('guard-theme', dark ? 'dark' : 'light')
        } catch {}
      }}
    >
      <Sun className="hidden dark:block" size={18} />
      <Moon className="dark:hidden" size={18} />
    </button>
  )
}
