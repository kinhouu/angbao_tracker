import { useMemo, useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { logAction } from '../lib/audit'
import { allYears, committedNotes, loadExtraYears, sgd, useAppData, currentUserId } from '../lib/data'

export default function InventoryPage() {
  const data = useAppData()
  const years = useMemo(() => allYears(data, loadExtraYears()), [data])
  const [picked, setPicked] = useState<number | null>(null)
  const year = picked ?? years[0]
  const [value, setValue] = useState('')
  const [qty, setQty] = useState('')
  const [error, setError] = useState('')
  const committed = committedNotes(data.records, year)

  async function add(e: FormEvent) {
    e.preventDefault()
    setError('')
    const v = Number(value), q = Number(qty || 0)
    if (!(v > 0) || q < 0) return setError('Enter a positive value')
    if (data.denominations.some((d) => d.value === v)) return setError('Denomination already exists')
    const uid = await currentUserId()
    const { error: err } = await supabase.from('denominations').insert({
      user_id: uid, value: v, label: `$${v}`, total_quantity: q, is_new_notes: true,
    })
    if (err) return setError(err.message)
    void logAction('UPDATE_INVENTORY', `Added $${v} x${q}`)
    setValue(''); setQty('')
    data.reload(['denominations'])
  }

  async function setQuantity(id: string, label: string, q: number) {
    if (!(q >= 0)) return
    const { error: err } = await supabase.from('denominations').update({ total_quantity: q }).eq('id', id)
    if (err) return setError(err.message)
    void logAction('UPDATE_INVENTORY', `${label} quantity set to ${q}`)
    data.reload(['denominations'])
  }

  async function del(id: string, label: string) {
    if (!confirm(`Delete denomination ${label}?`)) return
    const { error: err } = await supabase.from('denominations').delete().eq('id', id)
    if (err) return setError(err.message)
    void logAction('UPDATE_INVENTORY', `Deleted ${label}`)
    data.reload(['denominations'])
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <label className="font-medium">Committed for year</label>
        <select className="input w-auto" value={year} onChange={(e) => setPicked(Number(e.target.value))}>
          {years.map((y) => <option key={y}>{y}</option>)}
        </select>
      </div>

      <form onSubmit={add} className="card flex flex-wrap items-end gap-3">
        <label className="text-sm">Value ($)<input className="input w-28" type="number" min={1} step="any" value={value} onChange={(e) => setValue(e.target.value)} /></label>
        <label className="text-sm">Initial quantity<input className="input w-28" type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} /></label>
        <button className="btn">Add denomination</button>
        {error && <span className="text-sm text-red-600">{error}</span>}
      </form>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data.denominations.map((d) => {
          const c = committed[String(d.value)] ?? 0
          const avail = d.total_quantity - c
          return (
            <div key={d.id} className="card space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xl font-bold text-crimson-600 dark:text-amber-warm">{sgd(d.value)}</p>
                <button className="text-red-600" onClick={() => del(d.id, d.label)} aria-label="Delete"><Trash2 size={16} /></button>
              </div>
              <label className="flex items-center gap-2 text-sm">On hand
                <input
                  key={d.total_quantity}
                  className="input w-24"
                  type="number"
                  min={0}
                  defaultValue={d.total_quantity}
                  onBlur={(e) => Number(e.target.value) !== d.total_quantity && setQuantity(d.id, d.label, Number(e.target.value))}
                />
              </label>
              <p className="text-sm">Committed: {c}</p>
              <p className={`text-sm font-semibold ${avail < 0 ? 'text-red-600' : ''}`}>Available: {avail}{avail < 0 && ' (short)'}</p>
            </div>
          )
        })}
      </div>
    </div>
  )
}
