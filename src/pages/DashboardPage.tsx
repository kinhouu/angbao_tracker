import { useMemo, useState } from 'react'
import { ShieldAlert, X } from 'lucide-react'
import { ALERT_KEY } from '../lib/auth'
import { allYears, committedNotes, loadExtraYears, sgd, useAppData, type AngbaoRecord } from '../lib/data'

function Kpi({ title, main, sub, tone }: { title: string; main: string; sub: string; tone?: string }) {
  return (
    <div className={`card ${tone ?? ''}`}>
      <p className="text-xs uppercase tracking-wide opacity-70">{title}</p>
      <p className="text-2xl font-bold">{main}</p>
      <p className="text-sm opacity-80">{sub}</p>
    </div>
  )
}

const sum = (rs: AngbaoRecord[]) => rs.reduce((s, r) => s + Number(r.amount), 0)

export default function DashboardPage() {
  const data = useAppData()
  const years = useMemo(() => allYears(data, loadExtraYears()), [data])
  const [picked, setPicked] = useState<number | null>(null)
  const year = picked ?? years[0]
  const [alert, setAlert] = useState<string | null>(sessionStorage.getItem(ALERT_KEY))

  const yr = useMemo(() => data.records.filter((r) => r.year === year), [data.records, year])
  const active = useMemo(() => yr.filter((r) => r.status === 'active'), [yr])
  const packed = active.filter((r) => r.is_packed)
  const gifted = active.filter((r) => r.is_gifted)
  const unpacked = active.filter((r) => !r.is_packed)
  const absent = yr.filter((r) => r.status === 'absent').length
  const missed = yr.filter((r) => r.status === 'missed').length
  const recv = data.received.filter((r) => r.year === year)

  const committed = useMemo(() => committedNotes(data.records, year), [data.records, year])

  const byCat = useMemo(() => {
    const m = new Map<string, AngbaoRecord[]>()
    for (const r of active) {
      const k = r.category_name_snapshot || 'Uncategorised'
      m.set(k, [...(m.get(k) ?? []), r])
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [active])

  const dismiss = () => {
    sessionStorage.removeItem(ALERT_KEY)
    setAlert(null)
  }

  return (
    <div className="space-y-4">
      {alert && (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-red-400 bg-red-50 p-3 text-red-800 dark:border-red-700 dark:bg-red-950 dark:text-red-200">
          <ShieldAlert className="mt-0.5 shrink-0" size={20} />
          <div className="flex-1">
            <p className="font-semibold">Security Alert</p>
            <p className="text-sm">{alert}</p>
          </div>
          <button onClick={dismiss} aria-label="Dismiss"><X size={18} /></button>
        </div>
      )}
      {data.error && <p className="text-red-600">{data.error}</p>}

      <div className="flex items-center gap-2">
        <label className="font-medium">Year</label>
        <select className="input w-auto" value={year} onChange={(e) => setPicked(Number(e.target.value))}>
          {years.map((y) => <option key={y}>{y}</option>)}
        </select>
      </div>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Kpi title="Total Beneficiaries" main={String(yr.length)} sub={`${absent} absent · ${missed} missed`} />
        <Kpi title="Packed" main={`${packed.length} / ${active.length}`} sub={`${sgd(sum(packed))} packed`} />
        <Kpi title="Given (Gifted)" main={`${gifted.length} / ${active.length}`} sub={`${sgd(sum(gifted))} given`} />
        <Kpi title="Unpacked" main={`${unpacked.length} / ${active.length}`} sub={`${sgd(sum(unpacked))} remaining`} />
        <Kpi title="Received 🧧" main={String(recv.length)} sub={`${sgd(recv.reduce((s, r) => s + Number(r.amount), 0))} received`} tone="border-emerald-500!" />
      </section>

      <section className="card">
        <h2 className="mb-2 font-semibold">SGD Bill Inventory Health ({year})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left opacity-70"><th>Denomination</th><th>On hand</th><th>Committed</th><th>Available</th></tr></thead>
            <tbody>
              {data.denominations.map((d) => {
                const c = committed[String(d.value)] ?? 0
                const avail = d.total_quantity - c
                return (
                  <tr key={d.id} className="border-t border-black/10 dark:border-white/10">
                    <td className="py-1">{sgd(d.value)}</td>
                    <td>{d.total_quantity}</td>
                    <td>{c}</td>
                    <td className={avail < 0 ? 'font-bold text-red-600' : ''}>{avail}{avail < 0 && ' (short)'}</td>
                  </tr>
                )
              })}
              {data.denominations.length === 0 && <tr><td colSpan={4} className="py-2 opacity-60">No denominations yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">Category Breakdown ({year})</h2>
        {byCat.length === 0 && <p className="text-sm opacity-60">No active records for {year}.</p>}
        {byCat.map(([cat, rs]) => (
          <div key={cat} className="card">
            <h3 className="mb-2 font-semibold text-crimson-600 dark:text-amber-warm">{cat}</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <NameList title="Given" names={rs.filter((r) => r.is_gifted)} />
              <NameList title="Packed" names={rs.filter((r) => r.is_packed)} />
              <NameList title="Unpacked" names={rs.filter((r) => !r.is_packed)} />
            </div>
          </div>
        ))}
      </section>
    </div>
  )
}

function NameList({ title, names }: { title: string; names: AngbaoRecord[] }) {
  return (
    <div>
      <p className="text-sm font-medium">{title} ({names.length})</p>
      <ul className="text-sm opacity-80">
        {names.map((r) => <li key={r.id}>{r.beneficiary_name_snapshot}</li>)}
        {names.length === 0 && <li className="opacity-50">—</li>}
      </ul>
    </div>
  )
}
