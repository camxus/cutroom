/** The one thing kept on this device: which public projects were opened. Their data always comes from Supabase. */
import * as React from 'react'

const KEY = 'cutONE:shared-slugs'
const read = (): string[] => {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}
let slugs: string[] | undefined
const subs = new Set<() => void>()
const snapshot = () => (slugs ??= read())
const set = (next: string[]) => {
  slugs = next
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* private mode: kept for this visit */ }
  subs.forEach((f) => f())
}
const empty: string[] = []

export const rememberShared = (slug: string) => { if (!snapshot().includes(slug)) set([...snapshot(), slug]) }
export const forgetShared = (slug: string) => { if (snapshot().includes(slug)) set(snapshot().filter((s) => s !== slug)) }
export const useSharedSlugs = () => React.useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), snapshot, () => empty)
