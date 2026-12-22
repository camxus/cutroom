'use client'
/** Who is signed in. Nobody signed in means a public viewer. */
import * as React from 'react'
import { USE_MOCKS } from './env'
import { MANAGER } from './mock-data'
import type { User } from '@supabase/supabase-js'
import * as account from './account'
import { supabase } from './api/client'
import { load, save, dataKey } from './persist'

/** `roles` are the views this user chose in their settings. `manager` is true when they may use the manager view. */
export interface Session { email: string; manager: boolean; roles: string[] }

export const ROLES_CHANGED = 'cutroom:roles-changed'

/** A video editor is always a manager. Someone with no saved role is a client. */
export function normalizeRoles(roles: string[]): string[] {
  const set = new Set(roles.filter((r) => r === 'video_editor' || r === 'manager' || r === 'client'))
  if (set.has('video_editor')) set.add('manager')
  return set.size ? [...set] : ['client']
}

export const sessionOf = (email: string, roles: string[]): Session => {
  const all = normalizeRoles(roles)
  return { email: email.toLowerCase(), manager: all.includes('manager'), roles: all }
}

async function fetchRoles(user: User): Promise<string[]> {
  const { data } = await supabase().from('user_roles').select('role').eq('user_id', user.id).eq('enabled', true)
  const saved = (data ?? []).map((r) => r.role as string)
  return saved.length ? saved : ((user.user_metadata.roles as string[] | undefined) ?? [])
}

/** With Supabase, its session is the truth. Without it, the sign-in is remembered on this device. */
/** Demo mode opens signed in as the demo manager, until someone signs out or signs in. */
function firstSession(): Session | null {
  if (USE_MOCKS && typeof window !== 'undefined' && localStorage.getItem(`cutroom:${dataKey('session')}`) === null) {
    return sessionOf(MANAGER.email, ['manager'])
  }
  const saved = load<Partial<Session> | null>(dataKey('session'), null)
  return saved?.email ? sessionOf(saved.email, saved.roles ?? (saved.manager ? ['manager'] : ['client'])) : null
}

export function useSession() {
  const accounts = account.connected()
  // undefined means "still checking".
  const [session, set] = React.useState<Session | null | undefined>(() => (accounts ? undefined : firstSession()))
  React.useEffect(() => {
    if (!accounts) return
    let user: User | null = null
    const apply = async () => {
      if (!user?.email) return set(null)
      const current = user
      const roles = await fetchRoles(current)
      if (user?.id === current.id) set(sessionOf(current.email!, roles))
    }
    // Calling Supabase inside the auth callback can deadlock, so defer it.
    const { data } = supabase().auth.onAuthStateChange((_, s) => {
      user = s?.user ?? null
      setTimeout(apply, 0)
    })
    const refresh = () => void apply()
    window.addEventListener(ROLES_CHANGED, refresh)
    return () => {
      data.subscription.unsubscribe()
      window.removeEventListener(ROLES_CHANGED, refresh)
    }
  }, [accounts])
  const signIn = (next: { email: string; manager: boolean; roles?: string[] }) => {
    const s = sessionOf(next.email, next.roles ?? (next.manager ? ['manager'] : ['client']))
    save(dataKey('session'), s)
    set(s)
  }
  const signOut = async () => {
    if (accounts) await account.signOut()
    else { save(dataKey('session'), null); set(null) }
  }
  return { session, signIn, signOut }
}
