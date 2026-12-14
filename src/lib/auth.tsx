import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, seedDefaultsIfNeeded } from './supabase'

interface AuthCtx {
  session: Session | null
  loading: boolean
  recovery: boolean
}
const Ctx = createContext<AuthCtx>({ session: null, loading: true, recovery: false })
export const useAuth = () => useContext(Ctx)

export const ALERT_KEY = 'security_alert'

/** Calls the Netlify function once per login; stores any suspicious result for the dashboard banner. */
export async function logSession(session: Session) {
  try {
    const res = await fetch('/.netlify/functions/log-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({
        browser: navigator.userAgent,
        device: (navigator as any).userAgentData?.platform ?? navigator.platform,
        screenDimensions: `${screen.width}x${screen.height}`,
      }),
    })
    if (res.ok) {
      const data = await res.json()
      if (data.isSuspicious) sessionStorage.setItem(ALERT_KEY, data.reason ?? 'Suspicious login detected')
    }
  } catch {
    /* logging must never block login */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [recovery, setRecovery] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (event === 'SIGNED_OUT') {
        setRecovery(false)
        sessionStorage.removeItem(ALERT_KEY)
      }
      if (event === 'SIGNED_IN' && s) {
        // Defer to avoid deadlocking the auth callback.
        setTimeout(async () => {
          // Only once per browser session: skip the extra round trips on token refreshes.
          const flag = `seeded_${s.user.id}`
          if (sessionStorage.getItem(flag)) return
          sessionStorage.setItem(flag, '1')
          // Fallback: the on_auth_user_created trigger normally creates this row; never overwrite it.
          await supabase.from('profiles').upsert(
            { id: s.user.id, email: s.user.email, username: s.user.user_metadata?.username },
            { onConflict: 'id', ignoreDuplicates: true },
          )
          await seedDefaultsIfNeeded(s.user.id)
          window.dispatchEvent(new Event('angbao:seeded'))
        }, 0)
      }
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  return <Ctx.Provider value={{ session, loading, recovery }}>{children}</Ctx.Provider>
}
