import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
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

type TableKey = 'denominations' | 'categories' | 'beneficiaries' | 'records' | 'received'

export interface AppData {
  denominations: Denomination[]
  categories: Category[]
  beneficiaries: Beneficiary[]
  records: AngbaoRecord[]
  received: ReceivedRecord[]
  loading: boolean
  error: string
  /** Refetch only the given tables (all by default). */
  reload: (tables?: TableKey[]) => Promise<void>
  /** Instantly apply a change to a record in local state (optimistic UI). */
  patchRecord: (id: string, patch: Partial<AngbaoRecord>) => void
}

const empty = {
  denominations: [] as Denomination[],
  categories: [] as Category[],
  beneficiaries: [] as Beneficiary[],
  records: [] as AngbaoRecord[],
  received: [] as ReceivedRecord[],
}

const QUERIES: Record<TableKey, () => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>> = {
  denominations: () => supabase.from('denominations').select('*').order('value'),
  categories: () => supabase.from('categories').select('*').order('name'),
  beneficiaries: () => supabase.from('beneficiaries').select('*').order('name'),
  records: () => supabase.from('angbao_records').select('*'),
  received: () => supabase.from('received_records').select('*'),
}
const ALL: TableKey[] = ['denominations', 'categories', 'beneficiaries', 'records', 'received']

const DataCtx = createContext<AppData | null>(null)

/** Loads all data once and shares it across pages so navigating doesn't refetch everything. */
export function DataProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(empty)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const reload = useCallback(async (tables: TableKey[] = ALL) => {
    const results = await Promise.all(tables.map((t) => QUERIES[t]()))
    const err = results.find((x) => x.error)?.error
    setError(err ? err.message : '')
    setState((prev) => {
      const next = { ...prev } as Record<TableKey, unknown[]>
      tables.forEach((t, i) => { if (!results[i].error) next[t] = results[i].data ?? [] })
      return next as unknown as typeof prev
    })
    setLoading(false)
  }, [])

  const patchRecord = useCallback((id: string, patch: Partial<AngbaoRecord>) => {
    setState((prev) => ({ ...prev, records: prev.records.map((r) => (r.id === id ? { ...r, ...patch } : r)) }))
  }, [])

  useEffect(() => {
    reload()
    const onSeed = () => reload(['denominations', 'categories'])
    window.addEventListener('angbao:seeded', onSeed)
    return () => window.removeEventListener('angbao:seeded', onSeed)
  }, [reload])

  const value = useMemo(
    () => ({ ...state, loading, error, reload, patchRecord }),
    [state, loading, error, reload, patchRecord],
  )
  return createElement(DataCtx.Provider, { value }, children)
}

export function useAppData(): AppData {
  const ctx = useContext(DataCtx)
  if (!ctx) throw new Error('useAppData must be used inside DataProvider')
  return ctx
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

/** Cached local session user id — avoids a network round trip (auth.getUser) on every write. */
export async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession()
  return data.session!.user.id
}
