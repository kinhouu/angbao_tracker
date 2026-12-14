import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL as string,
  import.meta.env.VITE_SUPABASE_ANON_KEY as string,
)

export const DEFAULT_DENOMINATIONS = [2, 5, 10, 50, 100]
export const DEFAULT_CATEGORIES = [
  'Father Side',
  'Mother Side',
  'Nieces & Nephews',
  'Friends & Colleagues',
]

/** Seed default SGD denominations and starter categories if the user has none. */
export async function seedDefaultsIfNeeded(userId: string) {
  const [{ count: dCount }, { count: cCount }] = await Promise.all([
    supabase.from('denominations').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    supabase.from('categories').select('id', { count: 'exact', head: true }).eq('user_id', userId),
  ])
  if (!dCount) {
    await supabase.from('denominations').insert(
      DEFAULT_DENOMINATIONS.map((value) => ({
        user_id: userId,
        value,
        label: `$${value}`,
        total_quantity: 0,
        is_new_notes: true,
      })),
    )
  }
  if (!cCount) {
    await supabase
      .from('categories')
      .insert(DEFAULT_CATEGORIES.map((name) => ({ user_id: userId, name, is_archived: false })))
  }
}
