'use client'
import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { authApi } from '@/lib/api/authApi'
import { configured, supabase } from '@/lib/api/client'
import { queryClient } from '@/lib/query-client'
import { keys } from './query-keys'

export function useSession() {
  const q = useQuery({ queryKey: keys.session, queryFn: () => (configured ? authApi.session() : null), staleTime: Infinity })
  return { session: q.data ?? null, loading: q.isPending }
}

/** Mounted once: drops the previous person's data when the account changes. */
export function useAuthListener() {
  React.useEffect(() => {
    if (!configured) return
    let user: string | undefined
    const { data } = supabase().auth.onAuthStateChange((event, s) => {
      // A refresh only matters if the app thinks you are signed out, e.g. it started while offline.
      if (event === 'TOKEN_REFRESHED' && queryClient.getQueryData(keys.session)) return
      const changed = user !== s?.user.id
      user = s?.user.id
      // Calling Supabase inside this callback can deadlock, so defer.
      setTimeout(() => {
        if (changed) {
          queryClient.removeQueries({ queryKey: ['db'] })
          void queryClient.invalidateQueries({ queryKey: ['public'] })
        }
        void queryClient.invalidateQueries({ queryKey: keys.session })
      }, 0)
    })
    return () => data.subscription.unsubscribe()
  }, [])
}

export const signOut = () => authApi.signOut()
