import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { logSession } from '../lib/auth'
import { ThemeToggle } from '../lib/theme'

export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="absolute right-4 top-4"><ThemeToggle /></div>
      <div className="card w-full max-w-sm space-y-4">
        <h1 className="text-center text-2xl font-bold text-crimson-600 dark:text-amber-warm">🧧 {title}</h1>
        {children}
      </div>
    </div>
  )
}

export function Login() {
  const nav = useNavigate()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    let email = identifier.trim()
    if (!email.includes('@')) {
      const { data, error: rpcErr } = await supabase.rpc('get_email_by_username', { p_username: email })
      if (rpcErr || !data) {
        setBusy(false)
        return setError('Invalid username or password')
      }
      email = data as string
    }
    const { data, error: err } = await supabase.auth.signInWithPassword({ email, password })
    if (err || !data.session) {
      setBusy(false)
      return setError('Invalid username/email or password')
    }
    await logSession(data.session)
    nav('/')
  }

  return (
    <AuthShell title="Angbao Tracker">
      <form onSubmit={submit} className="space-y-3">
        <input className="input" placeholder="Username or email" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
        <input className="input" type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button className="btn w-full" disabled={busy}>{busy ? 'Signing in…' : 'Log in'}</button>
      </form>
      <div className="flex justify-between text-sm">
        <Link to="/forgot-password" className="underline">Forgot password?</Link>
        <Link to="/register" className="underline">Register</Link>
      </div>
    </AuthShell>
  )
}

export function Register() {
  const nav = useNavigate()
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const name = username.trim()
    const { data: taken } = await supabase.rpc('get_email_by_username', { p_username: name })
    if (taken) {
      setBusy(false)
      return setError('Username is already taken')
    }
    const { data, error: err } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { username: name } },
    })
    if (err) {
      setBusy(false)
      return setError(err.message)
    }
    if (data.session) {
      // Create profile (ignore failure if a DB trigger already did) — defaults are seeded on sign-in.
      await supabase.from('profiles').upsert({ id: data.session.user.id, username: name, email: email.trim() })
      await logSession(data.session)
      nav('/')
    } else {
      setBusy(false)
      setInfo('Check your email to confirm your account, then log in.')
    }
  }

  return (
    <AuthShell title="Create account">
      <form onSubmit={submit} className="space-y-3">
        <input className="input" placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)} required />
        <input className="input" type="email" placeholder="Email (for password recovery)" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="input" type="password" placeholder="Password (min 6 chars)" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="text-sm text-red-600">{error}</p>}
        {info && <p className="text-sm text-green-600">{info}</p>}
        <button className="btn w-full" disabled={busy}>{busy ? 'Creating…' : 'Register'}</button>
      </form>
      <p className="text-center text-sm">Have an account? <Link to="/login" className="underline">Log in</Link></p>
    </AuthShell>
  )
}

export function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (err) setError(err.message)
    else setMsg('If that email exists, a reset link has been sent.')
  }

  return (
    <AuthShell title="Forgot password">
      <form onSubmit={submit} className="space-y-3">
        <input className="input" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        {error && <p className="text-sm text-red-600">{error}</p>}
        {msg && <p className="text-sm text-green-600">{msg}</p>}
        <button className="btn w-full">Send reset link</button>
      </form>
      <p className="text-center text-sm"><Link to="/login" className="underline">Back to login</Link></p>
    </AuthShell>
  )
}

export function ResetPassword() {
  const nav = useNavigate()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    const { error: err } = await supabase.auth.updateUser({ password })
    if (err) return setError(err.message)
    await supabase.auth.signOut()
    nav('/login')
  }

  return (
    <AuthShell title="Reset password">
      <form onSubmit={submit} className="space-y-3">
        <input className="input" type="password" placeholder="New password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button className="btn w-full">Update password</button>
      </form>
    </AuthShell>
  )
}
