'use client'
import { useQuery } from '@tanstack/react-query'
import { activityApi } from '@/lib/api/activityApi'
import type { Activity } from '@/lib/types'
import { keys } from './query-keys'
import { useAction } from './use-action'
import { useSession } from './use-auth'

const none: Activity[] = []

export function useActivity() {
  const { session } = useSession()
  const q = useQuery({ queryKey: keys.activity, queryFn: activityApi.list, enabled: !!session, refetchInterval: 60_000 })
  return { entries: q.data ?? none, markRead: useAction(activityApi.markRead) }
}
