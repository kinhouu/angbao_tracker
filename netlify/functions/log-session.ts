import type { Context } from '@netlify/functions'
import { createClient } from '@supabase/supabase-js'

interface KnownDevice {
  browser: string
  device: string
  screenDimensions: string
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

export default async (req: Request, _ctx: Context) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const auth = req.headers.get('authorization') ?? ''
  if (!auth.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401)

  // Use the caller's JWT with the anon key so RLS (user_id = auth.uid()) applies; no service key needed.
  const supabase = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  })
  const { data: userData, error: userErr } = await supabase.auth.getUser(auth.slice(7))
  if (userErr || !userData.user) return json({ error: 'Unauthorized' }, 401)
  const userId = userData.user.id

  const body = await req.json().catch(() => ({}))
  const current: KnownDevice = {
    browser: String(body.browser ?? 'unknown').slice(0, 300),
    device: String(body.device ?? 'unknown').slice(0, 100),
    screenDimensions: String(body.screenDimensions ?? 'unknown').slice(0, 20),
  }

  const ip = req.headers.get('x-nf-client-connection-ip') ?? 'unknown'
  const country = req.headers.get('x-country') ?? 'unknown'

  const { data: profile } = await supabase.from('profiles').select('known_devices').eq('id', userId).single()
  const known: KnownDevice[] = Array.isArray(profile?.known_devices) ? profile!.known_devices : []

  const isKnown = known.some(
    (d) =>
      d.browser === current.browser &&
      d.device === current.device &&
      d.screenDimensions === current.screenDimensions,
  )

  const reasons: string[] = []
  if (country !== 'SG') reasons.push(`Login from outside Singapore (${country})`)
  if (known.length > 0 && !isKnown) reasons.push('Login from a new device or browser')
  const isSuspicious = reasons.length > 0
  const reason = reasons.join('; ')

  if (!isKnown) {
    await supabase
      .from('profiles')
      .update({ known_devices: [...known, current].slice(-20) })
      .eq('id', userId)
  }

  await supabase.from('audit_logs').insert({
    user_id: userId,
    action_type: 'login',
    details: isSuspicious ? reason : 'Successful login',
    ip_address: ip,
    country,
    browser: current.browser,
    device: current.device,
    screen_dimensions: current.screenDimensions,
    is_suspicious: isSuspicious,
    suspicious_reason: isSuspicious ? reason : null,
  })

  return json({ isSuspicious, reason: isSuspicious ? reason : null })
}
