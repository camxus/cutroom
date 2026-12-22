'use client'
import * as React from 'react'
import { load, save as store, dataKey } from './persist'
import { newToken } from './job-utils'
import type { ShareSettings, Workspace } from './types'

export interface Project { id: string; workspaceId: string; name: string; rate: number; downpayment: number; downpaymentPaid: boolean; paid: boolean; number: number; description?: string; delivery?: Record<string, number>; typePrices?: Record<string, number>; notes?: string; public?: boolean; expressType?: 'percent' | 'flat'; expressValue?: number; currency?: string; sharing?: ShareSettings; updates?: { at: string; text: string }[] }

let all: Project[] = load(dataKey('projects'), [])
const subs = new Set<() => void>()
const sub = (f: () => void) => (subs.add(f), () => void subs.delete(f))
const emit = (next: Project[]) => { all = next; store(dataKey('projects'), next); subs.forEach((f) => f()) }

/** Every workspace has a General project that holds jobs with no project. */
export const generalId = (ws: string) => `${ws}-general`
const general = (ws: string): Project => ({ id: generalId(ws), workspaceId: ws, name: 'General', rate: 500, downpayment: 0, downpaymentPaid: false, paid: false, number: 1 })

export const projectsOf = (list: Project[], ws: string) => {
  const mine = list.filter((p) => p.workspaceId === ws)
  return mine.some((p) => p.id === generalId(ws)) ? mine : [general(ws), ...mine]
}

/** Projects saved before sharing moved off the workspace keep the people the workspace had invited. */
export const projectSharing = (p: Project, ws: Workspace): ShareSettings =>
  p.sharing ?? { ...ws.sharing, visibility: p.public ? 'public' : ws.sharing.visibility, token: `${ws.sharing.token}-${p.id}` }

export const privateSharing = (): ShareSettings => ({ visibility: 'private', token: newToken(), revoked: false, invites: [] })

export function useProjects(ws: string) {
  const list = React.useSyncExternalStore(sub, () => all, () => all)
  const projects = projectsOf(list, ws)
  const save = (p: Project) => emit(all.some((x) => x.id === p.id) ? all.map((x) => (x.id === p.id ? p : x)) : [...all, p])
  const add = (name: string) => save({ ...general(ws), id: crypto.randomUUID(), name, number: projects.length + 1, sharing: privateSharing() })
  return { projects, save, add }
}

export interface Billing { name: string; address: string; email: string; payment: string }
const noBilling: Billing = { name: '', address: '', email: '', payment: '' }
let billing: Record<string, Billing> = load(dataKey('billing'), {})
export function useBilling(ws: string) {
  const b = React.useSyncExternalStore(sub, () => billing, () => billing)[ws] ?? noBilling
  return [b, (next: Billing) => { billing = { ...billing, [ws]: next }; store(dataKey('billing'), billing); subs.forEach((f) => f()) }] as const
}

export const useAllProjects = () => React.useSyncExternalStore(sub, () => all, () => all)
let billingList: (Billing & { id: string })[] = []
let billingFrom: Record<string, Billing> | null = null
const billingSnapshot = () => {
  if (billingFrom !== billing) { billingFrom = billing; billingList = Object.entries(billing).map(([id, b]) => billingList.find((x) => x.id === id && x.name === b.name && x.address === b.address && x.email === b.email && x.payment === b.payment) ?? { ...b, id }) }
  return billingList
}
export const useAllBilling = () => React.useSyncExternalStore(sub, billingSnapshot, billingSnapshot)
