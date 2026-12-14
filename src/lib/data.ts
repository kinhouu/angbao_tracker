import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

export interface Denomination { id: string; user_id: string; value: number; label: string; total_quantity: number; is_new_notes: boolean }
export interface Category { id: string; user_id: string; name: string; is_archived: boolean }
export interface Beneficiary { id: string; user_id: string; name: string; category_id: string | null; default_amount: number | null; is_archived: boolean }
export type Status = 'active' | 'absent' | 'missed'
export interface AngbaoRecord {
  id: string; user_id: string; year: number; beneficiary_id: string | null
  beneficiary_name_snapshot: string; category_name_snapshot: string | null
  amount: number; bill_breakdown: Record<string, number> | null
  is_packed: boolean; is_gifted: boolean; status: Status; packet_description: string | null
}
export interface ReceivedRecord {
  id: string; user_id: string; year: number; giver_name: string; category_name: string | null
  amount: number; method: 'cash' | 'paynow'; notes: string | null
}

export interface AppData {
  denominations: Denomination[]
  categories: Category[]
  beneficiaries: Beneficiary[]
  records: AngbaoRecord[]
  received: ReceivedRecord[]
  loading: boolean
  error: string
  reload: () => Promise<void>
}

export function useAppData(): AppData {
  const [state, setState] = useState({
    denominations: [] as Denomination[],
    categories: [] as Category[],
    beneficiaries: [] as Beneficiary[],
    records: [] as AngbaoRecord[],
    received: [] as ReceivedRecord[],
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    const [d, c, b, r, rc] = await Promise.all([
      supabase.from('denominations').select('*').order('value'),
      supabase.from('categories').select('*').order('name'),
      supabase.from('beneficiaries').select('*').order('name'),
      supabase.from('angbao_records').select('*'),
      supabase.from('received_records').select('*'),
    ])
    const err = [d, c, b, r, rc].find((x) => x.error)?.error
    setError(err ? err.message : '')
    setState({
      denominations: (d.data ?? []) as Denomination[],
      categories: (c.data ?? []) as Category[],
      beneficiaries: (b.data ?? []) as Beneficiary[],
      records: (r.data ?? []) as AngbaoRecord[],
      received: (rc.data ?? []) as ReceivedRecord[],
    })
    setLoading(false)
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  return { ...state, loading, error, reload }
}

export const sgd = (n: number) => `$${Number(n || 0).toLocaleString('en-SG', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`

export function allYears(d: Pick<AppData, 'records' | 'received'>, extra: number[] = []): number[] {
  const s = new Set<number>([...d.records.map((r) => r.year), ...d.received.map((r) => r.year), ...extra])
  if (s.size === 0) s.add(new Date().getFullYear())
  return [...s].sort((a, b) => b - a)
}

export const EXTRA_YEARS_KEY = 'angbao_extra_years'
export function loadExtraYears(): number[] {
  try { return JSON.parse(localStorage.getItem(EXTRA_YEARS_KEY) ?? '[]') } catch { return [] }
}

/** Notes committed per denomination value (records with is_packed OR is_gifted) in a given year. */
export function committedNotes(records: AngbaoRecord[], year: number): Record<string, number> {
  const out: Record<string, number> = {}
  for (const r of records) {
    if (r.year !== year || r.status !== 'active' || !(r.is_packed || r.is_gifted)) continue
    for (const [k, q] of Object.entries(r.bill_breakdown ?? {})) out[k] = (out[k] ?? 0) + Number(q)
  }
  return out
}

export function breakdownTotal(bb: Record<string, number>): number {
  return Object.entries(bb).reduce((s, [k, q]) => s + Number(k) * Number(q), 0)
}
