import { useState } from 'react'
import { GoogleOAuthProvider, GoogleLogin } from '@react-oauth/google'
import { Link } from 'react-router-dom'
import { ArrowRight, LockKeyhole } from 'lucide-react'
import { Brand } from '../components/Brand'
import { authApi } from '../lib/api'
const id =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  '1052384919677-1ns5sa8sn2oc9q0f1ri4h9ci4oos833u.apps.googleusercontent.com'
export function Login({ ready }: { ready: () => void }) {
  const [error, setError] = useState('')
  const [busy, wait] = useState(false)
  return (
    <main className="centered signin">
      <Brand />
      <section className="panel">
        <LockKeyhole className="mx-auto text-primary" />
        <h1>Admin sign in</h1>
        <p>Use the Google account registered for this workspace.</p>
        <GoogleOAuthProvider
          clientId={id}
          onScriptLoadError={() =>
            setError('Google sign-in could not load. Check your connection and reload.')
          }
        >
          <GoogleLogin
            onSuccess={async (result) => {
              if (!result.credential)
                return setError('Google did not return a credential. Please retry.')
              wait(true)
              setError('')
              try {
                await authApi.googleLogin(result.credential)
                ready()
              } catch {
                setError('Unable to sign in. Check your administrator account and try again.')
              } finally {
                wait(false)
              }
            }}
            onError={() => setError('Sign-in was interrupted. Please try again.')}
          />
        </GoogleOAuthProvider>
        {busy && <p role="status">Checking your account…</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </section>
      <Link to="/demo" className="text-link">
        Explore the public demo <ArrowRight size={16} />
      </Link>
    </main>
  )
}
