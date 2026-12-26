import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL } from '@/lib/env'

export const configured = !!(SUPABASE_URL && SUPABASE_KEY)

let client: SupabaseClient | undefined
export function supabase() {
  if (!configured) throw new Error('Supabase keys are missing. See .env.example.')
  return (client ??= createClient(SUPABASE_URL, SUPABASE_KEY))
}

export function unwrap<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message)
  return data
}

/** Reads every row: the API returns at most 1000 per request. */
export async function all<T = Row>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const rows: T[] = []
  for (let from = 0; ; from += 1000) {
    const batch = (unwrap(await page(from, from + 999)) ?? []) as T[]
    rows.push(...batch)
    if (batch.length < 1000) return rows
  }
}

/** Removes files whose rows are already deleted. Resolves to how many could not be removed. */
export async function removeFiles(paths: string[]) {
  let left = 0
  for (let i = 0; i < paths.length; i += 500) {
    const batch = paths.slice(i, i + 500)
    const { error } = await supabase().storage.from('files').remove(batch)
    if (error) left += batch.length
  }
  return left
}

export type Row = Record<string, any>

export const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`
