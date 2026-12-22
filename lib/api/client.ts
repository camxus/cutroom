import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL } from '@/lib/env'

let client: SupabaseClient | undefined
export function supabase() {
  if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error('Supabase keys are missing. See .env.example.')
  return (client ??= createClient(SUPABASE_URL, SUPABASE_KEY))
}
export function unwrap<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message)
  return data
}
