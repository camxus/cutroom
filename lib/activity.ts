'use client'
/** Activity feed. The functions mirror the approved endpoints; data stays on this device for now. */
import * as React from 'react'
import { mockActivity } from './mock-activity'
import { load, save, dataKey } from './persist'
import { USE_MOCKS } from './env'

export type Audience = 'all' | 'managers'
export interface Activity {
  id: string; workspaceId: string; actor: string; type: string; entity: string; text: string
  href: string; assetId?: string; t?: number; commentId?: string; audience: Audience; at: string; readBy: string[]
}
const saved: Activity[] = load(dataKey('activity'), [])
let all: Activity[] = !USE_MOCKS || saved.some((a) => a.id.startsWith('mock-')) ? saved : [...saved, ...mockActivity()]
const subs = new Set<() => void>()
const set = (next: Activity[]) => { all = next.slice(0, 300); save(dataKey('activity'), all); subs.forEach((f) => f()) }

export function record(e: Omit<Activity, 'id' | 'at' | 'readBy'>) {
  const old = all[0]
  // Repeated edits to the same thing within 5 minutes become one entry.
  const merge = old && e.type.endsWith('.updated') && old.type === e.type && old.entity === e.entity && old.actor === e.actor && Date.now() - Date.parse(old.at) < 300_000
  set([{ ...e, id: crypto.randomUUID(), at: new Date().toISOString(), readBy: [] }, ...(merge ? all.slice(1) : all)])
}
/** PATCH /activity/:id */
export const markRead = (id: string, me: string) => set(all.map((a) => (a.id === id && !a.readBy.includes(me) ? { ...a, readBy: [...a.readBy, me] } : a)))
/** POST /activity/read-all */
export const readAll = (ids: string[], me: string) => set(all.map((a) => (ids.includes(a.id) && !a.readBy.includes(me) ? { ...a, readBy: [...a.readBy, me] } : a)))
/** GET /activity */
export const useActivity = () => React.useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => all, () => all)
