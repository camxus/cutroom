import * as React from 'react'

/** The most a free account can upload per file. The database enforces the same number. */
export const FREE_LIMIT = 50 * 1024 * 1024

let pro = false
let blocked: File[] = []
const subs = new Set<() => void>()
const set = (files: File[]) => { blocked = files; subs.forEach((f) => f()) }

export const setPro = (value: boolean) => { pro = value }
export const closeUpgrade = () => set([])
export const useBlockedFiles = () => React.useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => blocked, () => blocked)

/** The files this account may upload. Any that are too big open the upgrade menu. */
export function withinLimit(files: File[]) {
  if (pro) return files
  const big = files.filter((f) => f.size > FREE_LIMIT)
  // Opened a tick later, so it lands on top of any dialog the same action opens.
  if (big.length) setTimeout(() => set(big))
  return files.filter((f) => f.size <= FREE_LIMIT)
}
