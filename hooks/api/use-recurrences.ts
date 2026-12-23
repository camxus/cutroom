'use client'
import { useQuery } from '@tanstack/react-query'
import { recurrencesApi } from '@/lib/api/recurrencesApi'
import type { Recurrence } from '@/lib/types'
import { keys } from './query-keys'
import { useAction } from './use-action'
import { useSession } from './use-auth'

const none: Recurrence[] = []

export function useRecurrences(workspaceId: string) {
  const { session } = useSession()
  const q = useQuery({ queryKey: keys.recurrences, queryFn: recurrencesApi.list, enabled: !!session })
  return { recurrences: (q.data ?? none).filter((r) => r.workspaceId === workspaceId), stop: useAction(recurrencesApi.stop) }
}

export const useCreateRecurrence = () => useAction(recurrencesApi.create)
