import { useMemo, useState, type FormEvent } from 'react'
import { ChevronDown, ChevronRight, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { logAction } from '../lib/audit'
import {
  EXTRA_YEARS_KEY, allYears, currentUserId, breakdownTotal, loadExtraYears, sgd, useAppData,
  type AngbaoRecord, type Status,
} from '../lib/data'

export default function TrackerPage() {
  const data = useAppData()
  const [extraYears, setExtraYears] = useState<number[]>(loadExtraYears())
  const [mode, setMode] = useState<'giving' | 'receiving'>('giving')
  const [newYear, setNewYear] = useState('')
  const years = useMemo(() => allYears(data, extraYears), [data, extraYears])

  function addYear() {
    const y = Number(newYear)
    if (!Number.isInteger(y) || y < 2000 || y > 2100) return
    const next = [...new Set([...extraYears, y])]
    localStorage.setItem(EXTRA_YEARS_KEY, JSON.stringify(next))
    setExtraYears(next)
    setNewYear('')
  }

  return (
    <div className="space-y-4">
      {data.error && <p className="text-red-600">{data.error}</p>}

      {/* Yearly summary bar */}
      <div className="flex gap-3 overflow-x-auto pb-1">
        {years.map((y) => {
          const rs = data.records.filter((r) => r.year === y)
          return (
            <div key={y} className="card min-w-40 shrink-0 text-sm">
              <p className="font-bold text-crimson-600 dark:text-amber-warm">{y}</p>
              <p>{rs.length} beneficiaries</p>
              <p>Gifted {rs.filter((r) => r.is_gifted).length} · Absent {rs.filter((r) => r.status === 'absent').length} · Missed {rs.filter((r) => r.status === 'missed').length}</p>
            </div>
          )
        })}
        <div className="card flex min-w-48 shrink-0 items-center gap-2">
          <input className="input" type="number" placeholder="e.g. 2027" value={newYear} onChange={(e) => setNewYear(e.target.value)} />
          <button className="btn" onClick={addYear}>Add Year</button>
        </div>
      </div>

      <div className="flex gap-2">
        {(['giving', 'receiving'] as const).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={`rounded-lg px-4 py-2 font-medium ${mode === m ? 'bg-crimson-600 text-white dark:bg-amber-warm dark:text-slate-900' : 'card'}`}
          >
            {m === 'giving' ? 'Giving Angbao' : 'Receiving Angbao'}
          </button>
        ))}
      </div>

      {mode === 'giving' ? <Giving data={data} years={years} /> : <Receiving data={data} years={years} />}
    </div>
  )
}

type Data = ReturnType<typeof useAppData>

function Giving({ data, years }: { data: Data; years: number[] }) {
  const [year, setYear] = useState(years[0])
  const [benId, setBenId] = useState('')
  const [desc, setDesc] = useState('')
  const [qty, setQty] = useState<Record<string, number>>({})
  const [error, setError] = useState('')
  const [open, setOpen] = useState<Record<number, boolean>>({})

  const bens = data.beneficiaries.filter((b) => !b.is_archived)
  const total = breakdownTotal(qty)

  async function add(e: FormEvent) {
    e.preventDefault()
    setError('')
    const ben = bens.find((b) => b.id === benId)
    if (!ben) return setError('Select a beneficiary')
    if (total <= 0) return setError('Enter at least one note')
    const cat = data.categories.find((c) => c.id === ben.category_id)
    const bill_breakdown = Object.fromEntries(Object.entries(qty).filter(([, q]) => q > 0))
    const uid = await currentUserId()
    const { error: err } = await supabase.from('angbao_records').insert({
      user_id: uid,
      year,
      beneficiary_id: ben.id,
      beneficiary_name_snapshot: ben.name,
      category_name_snapshot: cat?.name ?? null,
      amount: total,
      bill_breakdown,
      is_packed: false,
      is_gifted: false,
      status: 'active',
      packet_description: desc.trim() || null,
    })
    if (err) return setError(err.message)
    void logAction('ADD_ANGBAO', `${ben.name} ${year} ${sgd(total)}`)
    setQty({}); setDesc(''); setBenId('')
    data.reload(['records'])
  }

  async function update(r: AngbaoRecord, patch: Partial<AngbaoRecord>, note: string) {
    data.patchRecord(r.id, patch) // optimistic: UI updates instantly
    const { error: err } = await supabase.from('angbao_records').update(patch).eq('id', r.id)
    if (err) {
      setError(err.message)
      data.reload(['records']) // roll back to server state
      return
    }
    void logAction('UPDATE_STATUS', `${r.beneficiary_name_snapshot} ${r.year}: ${note}`)
  }

  const setPacked = (r: AngbaoRecord, v: boolean) =>
    update(r, v ? { is_packed: true } : { is_packed: false, is_gifted: false }, v ? 'packed' : 'unpacked')
  const setGifted = (r: AngbaoRecord, v: boolean) =>
    update(r, v ? { is_gifted: true, is_packed: true } : { is_gifted: false }, v ? 'gifted' : 'ungifted')
  const setStatus = (r: AngbaoRecord, s: Status) =>
    update(r, s === 'active' ? { status: s } : { status: s, is_packed: false, is_gifted: false }, `status ${s}`)

  async function del(r: AngbaoRecord) {
    if (!confirm(`Delete angbao for ${r.beneficiary_name_snapshot}?`)) return
    const { error: err } = await supabase.from('angbao_records').delete().eq('id', r.id)
    if (err) return setError(err.message)
    void logAction('DELETE_ANGBAO', `${r.beneficiary_name_snapshot} ${r.year} ${sgd(r.amount)}`)
    data.reload(['records'])
  }

  return (
    <div className="space-y-4">
      <form onSubmit={add} className="card space-y-3">
        <h2 className="font-semibold">Add Angbao</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <select className="input" value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => <option key={y}>{y}</option>)}
          </select>
          <select className="input" value={benId} onChange={(e) => setBenId(e.target.value)}>
            <option value="">Beneficiary…</option>
            {bens.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <input className="input" placeholder="Red packet (e.g. DBS Gold Dragon)" value={desc} onChange={(e) => setDesc(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-3">
          {data.denominations.map((d) => (
            <label key={d.id} className="text-sm">
              {sgd(d.value)}
              <input
                className="input w-20"
                type="number"
                min={0}
                value={qty[String(d.value)] ?? ''}
                onChange={(e) => setQty({ ...qty, [String(d.value)]: Math.max(0, Number(e.target.value)) })}
              />
            </label>
          ))}
        </div>
        <div className="flex items-center gap-4">
          <p className="font-bold">Total: {sgd(total)}</p>
          <button className="btn">Add</button>
          {error && <span className="text-sm text-red-600">{error}</span>}
        </div>
      </form>

      {years.map((y) => {
        const rs = data.records.filter((r) => r.year === y)
        const isOpen = open[y] ?? y === years[0]
        return (
          <div key={y} className="card">
            <button className="flex w-full items-center gap-2 text-left font-semibold" onClick={() => setOpen({ ...open, [y]: !isOpen })}>
              {isOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
              {y} <span className="text-sm font-normal opacity-70">({rs.length} entries · {sgd(rs.reduce((s, r) => s + Number(r.amount), 0))})</span>
            </button>
            {isOpen && (
              <ul className="mt-3 space-y-2">
                {rs.length === 0 && <li className="text-sm opacity-60">No entries.</li>}
                {rs.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-black/10 p-2 text-sm dark:border-white/10">
                    <span className="font-medium">{r.beneficiary_name_snapshot}</span>
                    {r.category_name_snapshot && <span className="rounded-full bg-gold-400/30 px-2 py-0.5 text-xs">{r.category_name_snapshot}</span>}
                    <span className="flex gap-1">
                      {Object.entries(r.bill_breakdown ?? {}).map(([k, q]) => (
                        <span key={k} className="rounded bg-crimson-600/10 px-1.5 dark:bg-amber-warm/20">{q}×${k}</span>
                      ))}
                    </span>
                    {r.packet_description && <span className="italic opacity-70">{r.packet_description}</span>}
                    <span className="font-semibold">{sgd(r.amount)}</span>
                    <span className="ml-auto flex items-center gap-3">
                      <label className="flex items-center gap-1"><input type="checkbox" checked={r.is_packed} disabled={r.status !== 'active'} onChange={(e) => setPacked(r, e.target.checked)} />Packed</label>
                      <label className="flex items-center gap-1"><input type="checkbox" checked={r.is_gifted} disabled={r.status !== 'active'} onChange={(e) => setGifted(r, e.target.checked)} />Gifted</label>
                      <select className="input w-auto py-1" value={r.status} onChange={(e) => setStatus(r, e.target.value as Status)}>
                        <option value="active">Active</option>
                        <option value="absent">Absent</option>
                        <option value="missed">Missed</option>
                      </select>
                      <button onClick={() => del(r)} aria-label="Delete" className="text-red-600"><Trash2 size={16} /></button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      })}
    </div>
  )
}

function Receiving({ data, years }: { data: Data; years: number[] }) {
  const [year, setYear] = useState(years[0])
  const [giver, setGiver] = useState('')
  const [category, setCategory] = useState('')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<'cash' | 'paynow'>('cash')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  async function add(e: FormEvent) {
    e.preventDefault()
    setError('')
    const amt = Number(amount)
    if (!giver.trim() || !(amt > 0)) return setError('Giver name and a positive amount are required')
    const uid = await currentUserId()
    const { error: err } = await supabase.from('received_records').insert({
      user_id: uid, year, giver_name: giver.trim(), category_name: category || null,
      amount: amt, method, notes: notes.trim() || null,
    })
    if (err) return setError(err.message)
    void logAction('ADD_RECEIVED', `${giver.trim()} ${year} ${sgd(amt)} ${method}`)
    setGiver(''); setAmount(''); setNotes('')
    data.reload(['received'])
  }

  async function del(id: string) {
    if (!confirm('Delete this received record?')) return
    const { error: err } = await supabase.from('received_records').delete().eq('id', id)
    if (err) return setError(err.message)
    void logAction('DELETE_ANGBAO', `received record ${id}`)
    data.reload(['received'])
  }

  return (
    <div className="space-y-4">
      <form onSubmit={add} className="card space-y-3">
        <h2 className="font-semibold">Add Received Angbao</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <select className="input" value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => <option key={y}>{y}</option>)}
          </select>
          <input className="input" placeholder="Giver name" value={giver} onChange={(e) => setGiver(e.target.value)} />
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Category (optional)</option>
            {data.categories.filter((c) => !c.is_archived).map((c) => <option key={c.id}>{c.name}</option>)}
          </select>
          <input className="input" type="number" min={0} step="0.01" placeholder="Amount (SGD)" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <select className="input" value={method} onChange={(e) => setMethod(e.target.value as 'cash' | 'paynow')}>
            <option value="cash">Cash</option>
            <option value="paynow">PayNow</option>
          </select>
          <input className="input" placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <div className="flex items-center gap-4">
          <button className="btn">Add</button>
          {error && <span className="text-sm text-red-600">{error}</span>}
        </div>
      </form>

      {years.map((y) => {
        const rs = data.received.filter((r) => r.year === y)
        return (
          <div key={y} className="card">
            <h3 className="font-semibold">{y} <span className="text-sm font-normal opacity-70">({rs.length} · {sgd(rs.reduce((s, r) => s + Number(r.amount), 0))})</span></h3>
            <ul className="mt-2 space-y-1 text-sm">
              {rs.length === 0 && <li className="opacity-60">No entries.</li>}
              {rs.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-4 rounded-lg border border-black/10 p-2 dark:border-white/10">
                  <span className="font-medium">{r.giver_name}</span>
                  {r.category_name && <span className="rounded-full bg-gold-400/30 px-2 py-0.5 text-xs">{r.category_name}</span>}
                  <span className="font-semibold">{sgd(r.amount)}</span>
                  <span className="uppercase opacity-70">{r.method}</span>
                  {r.notes && <span className="italic opacity-70">{r.notes}</span>}
                  <button className="ml-auto text-red-600" onClick={() => del(r.id)} aria-label="Delete"><Trash2 size={16} /></button>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </div>
  )
}
