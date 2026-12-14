import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Download, Upload } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { logAction } from '../lib/audit'

interface Log {
  id: string; action_type: string; details: string | null; ip_address: string | null; country: string | null
  browser: string | null; device: string | null; screen_dimensions: string | null
  is_suspicious: boolean; suspicious_reason: string | null; created_at: string
}

const TABLES = ['denominations', 'categories', 'beneficiaries', 'angbao_records', 'received_records'] as const

export default function LogsBackupPage() {
  const [logs, setLogs] = useState<Log[]>([])
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    const { data } = await supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200)
    setLogs((data ?? []) as Log[])
  }, [])
  useEffect(() => { load() }, [load])

  async function exportJson() {
    setError(''); setMsg('')
    const out: Record<string, unknown> = { version: 1, exported_at: new Date().toISOString() }
    for (const t of TABLES) {
      const { data, error: err } = await supabase.from(t).select('*')
      if (err) return setError(`${t}: ${err.message}`)
      out[t] = data ?? []
    }
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `angbao-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
    await logAction('EXPORT_JSON', 'Exported backup')
    load()
  }

  async function importJson(file: File) {
    setError(''); setMsg('')
    let parsed: any
    try { parsed = JSON.parse(await file.text()) } catch { return setError('Invalid JSON file') }
    if (!parsed || typeof parsed !== 'object') return setError('Invalid backup structure')
    for (const t of TABLES) {
      if (parsed[t] !== undefined && !Array.isArray(parsed[t])) return setError(`"${t}" must be an array`)
    }
    if (!TABLES.some((t) => Array.isArray(parsed[t]))) return setError('Backup contains none of the expected tables')
    const req: Record<string, string[]> = {
      denominations: ['value'], categories: ['name'], beneficiaries: ['name'],
      angbao_records: ['year', 'beneficiary_name_snapshot', 'amount'], received_records: ['year', 'giver_name', 'amount'],
    }
    for (const t of TABLES) {
      for (const row of (parsed[t] ?? []) as any[]) {
        if (!row || typeof row !== 'object' || !row.id || req[t].some((k) => row[k] === undefined || row[k] === null)) {
          return setError(`Invalid row in "${t}" (needs id and ${req[t].join(', ')})`)
        }
      }
    }
    const { data: u } = await supabase.auth.getUser()
    const uid = u.user!.id
    const counts: string[] = []
    // Parents first so foreign keys resolve.
    for (const t of TABLES) {
      const rows = ((parsed[t] ?? []) as any[]).map((r) => ({ ...r, user_id: uid }))
      if (!rows.length) continue
      const { error: err } = await supabase.from(t).upsert(rows, { onConflict: 'id' })
      if (err) return setError(`Import failed at ${t}: ${err.message}`)
      counts.push(`${t}: ${rows.length}`)
    }
    await logAction('IMPORT_JSON', counts.join(', '))
    setMsg(`Imported — ${counts.join(', ')}`)
    load()
  }

  return (
    <div className="space-y-4">
      <section className="card space-y-3">
        <h2 className="font-semibold">Backup &amp; Restore</h2>
        <div className="flex flex-wrap gap-3">
          <button className="btn" onClick={exportJson}><Download size={16} /> Export JSON</button>
          <button className="btn" onClick={() => fileRef.current?.click()}><Upload size={16} /> Import JSON</button>
          <input
            ref={fileRef} type="file" accept="application/json,.json" hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) importJson(f); e.target.value = '' }}
          />
        </div>
        {msg && <p className="text-sm text-green-600">{msg}</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </section>

      <section className="card">
        <h2 className="mb-2 font-semibold">Activity Logs</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left opacity-70"><th>Time</th><th>Action</th><th>Details</th><th>Device</th><th>Location</th></tr></thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className={`border-t border-black/10 align-top dark:border-white/10 ${l.is_suspicious ? 'bg-red-100 dark:bg-red-950/60' : ''}`}>
                  <td className="whitespace-nowrap py-1 pr-2">{new Date(l.created_at).toLocaleString()}</td>
                  <td className="pr-2 font-medium">{l.action_type}</td>
                  <td className="pr-2">
                    {l.details}
                    {l.is_suspicious && (
                      <div className="mt-1 inline-flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-xs text-white">
                        <AlertTriangle size={12} /> Suspicious{l.suspicious_reason ? `: ${l.suspicious_reason}` : ''}
                      </div>
                    )}
                  </td>
                  <td className="pr-2">{l.device} {l.screen_dimensions}</td>
                  <td>{l.country} {l.ip_address}</td>
                </tr>
              ))}
              {logs.length === 0 && <tr><td colSpan={5} className="py-2 opacity-60">No activity yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
