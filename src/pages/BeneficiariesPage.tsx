import { useState, type FormEvent } from 'react'
import { Archive } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { logAction } from '../lib/audit'
import { sgd, useAppData, currentUserId } from '../lib/data'

export default function BeneficiariesPage() {
  const data = useAppData()
  const [catName, setCatName] = useState('')
  const [benName, setBenName] = useState('')
  const [benCat, setBenCat] = useState('')
  const [benAmt, setBenAmt] = useState('')
  const [error, setError] = useState('')

  const cats = data.categories.filter((c) => !c.is_archived)
  const bens = data.beneficiaries.filter((b) => !b.is_archived)

  async function addCategory(e: FormEvent) {
    e.preventDefault()
    setError('')
    const name = catName.trim()
    if (!name) return
    const uid = await currentUserId()
    const { error: err } = await supabase.from('categories').insert({ user_id: uid, name, is_archived: false })
    if (err) return setError(err.message)
    void logAction('CREATE_CATEGORY', name)
    setCatName('')
    data.reload(['categories'])
  }

  async function addBeneficiary(e: FormEvent) {
    e.preventDefault()
    setError('')
    const name = benName.trim()
    if (!name || !benCat) return setError('Name and an active category are required')
    const uid = await currentUserId()
    const { error: err } = await supabase.from('beneficiaries').insert({
      user_id: uid, name, category_id: benCat,
      default_amount: benAmt ? Number(benAmt) : null, is_archived: false,
    })
    if (err) return setError(err.message)
    void logAction('CREATE_BENEFICIARY', name)
    setBenName(''); setBenAmt('')
    data.reload(['beneficiaries'])
  }

  // Soft delete only: never hard-delete, past records keep their snapshot fields.
  async function archive(table: 'categories' | 'beneficiaries', id: string, name: string) {
    if (!confirm(`Archive "${name}"? Past records are kept.`)) return
    const { error: err } = await supabase.from(table).update({ is_archived: true }).eq('id', id)
    if (err) return setError(err.message)
    void logAction('ARCHIVE', `${table}: ${name}`)
    data.reload([table === 'categories' ? 'categories' : 'beneficiaries'])
  }

  return (
    <div className="space-y-3">
      {error && <p className="text-red-600">{error}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card space-y-3">
          <h2 className="font-semibold">Categories</h2>
          <form onSubmit={addCategory} className="flex gap-2">
            <input className="input" placeholder="New category" value={catName} onChange={(e) => setCatName(e.target.value)} />
            <button className="btn">Add</button>
          </form>
          <ul className="space-y-1 text-sm">
            {cats.map((c) => (
              <li key={c.id} className="flex items-center justify-between rounded-lg border border-black/10 p-2 dark:border-white/10">
                {c.name}
                <button className="text-red-600" onClick={() => archive('categories', c.id, c.name)} aria-label="Archive"><Archive size={16} /></button>
              </li>
            ))}
            {cats.length === 0 && <li className="opacity-60">No categories.</li>}
          </ul>
        </section>

        <section className="card space-y-3">
          <h2 className="font-semibold">Beneficiaries</h2>
          <form onSubmit={addBeneficiary} className="grid gap-2">
            <input className="input" placeholder="Name" value={benName} onChange={(e) => setBenName(e.target.value)} />
            <select className="input" value={benCat} onChange={(e) => setBenCat(e.target.value)}>
              <option value="">Category…</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input className="input" type="number" min={0} step="0.01" placeholder="Default amount (optional)" value={benAmt} onChange={(e) => setBenAmt(e.target.value)} />
            <button className="btn">Add beneficiary</button>
          </form>
          <ul className="space-y-1 text-sm">
            {bens.map((b) => (
              <li key={b.id} className="flex items-center justify-between rounded-lg border border-black/10 p-2 dark:border-white/10">
                <span>
                  {b.name}
                  <span className="ml-2 opacity-60">{data.categories.find((c) => c.id === b.category_id)?.name}</span>
                  {b.default_amount != null && <span className="ml-2 opacity-60">{sgd(b.default_amount)}</span>}
                </span>
                <button className="text-red-600" onClick={() => archive('beneficiaries', b.id, b.name)} aria-label="Archive"><Archive size={16} /></button>
              </li>
            ))}
            {bens.length === 0 && <li className="opacity-60">No beneficiaries.</li>}
          </ul>
        </section>
      </div>
    </div>
  )
}
