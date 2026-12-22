'use client'
/** Who is signed in. Nobody signed in means a public viewer. */
import * as React from 'react'
import { USE_MOCKS } from './env'
import { MANAGER } from './mock-data'
import type { User } from '@supabase/supabase-js'
import * as account from './account'
import { supabase } from './api/client'
import { load, save, dataKey } from './persist'

export interface Session { email: string; manager: boolean }

const fromUser = (u?: User | null): Session | null =>
  u?.email ? { email: u.email.toLowerCase(), manager: !!(u.user_metadata.roles as string[] | undefined)?.includes('manager') } : null

/** With Supabase, its session is the truth. Without it, the sign-in is remembered on this device. */
/** Demo mode opens signed in as the demo manager, until someone signs out or signs in. */
function firstSession(): Session | null {
  if (USE_MOCKS && typeof window !== 'undefined' && localStorage.getItem(`cutroom:${dataKey('session')}`) === null) {
    return { email: MANAGER.email, manager: true }
  }
  return load<Session | null>(dataKey('session'), null)
}

export function useSession() {
  const accounts = account.connected()
  // undefined means "still checking".
  const [session, set] = React.useState<Session | null | undefined>(() => (accounts ? undefined : firstSession()))
  React.useEffect(() => {
    if (!accounts) return
    const { data } = supabase().auth.onAuthStateChange((_, s) => set(fromUser(s?.user)))
    return () => data.subscription.unsubscribe()
  }, [accounts])
  const signIn = (next: Session) => { save(dataKey('session'), next); set(next) }
  const signOut = async () => {
    if (accounts) await account.signOut()
    else { save(dataKey('session'), null); set(null) }
  }
  return { session, signIn, signOut }
}
