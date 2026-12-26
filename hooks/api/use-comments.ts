'use client'
import { useQuery } from '@tanstack/react-query'
import { commentsApi } from '@/lib/api/commentsApi'
import type { Comment } from '@/lib/types'
import { keys } from './query-keys'
import { useAction } from './use-action'
import { useSession } from './use-auth'

const none: Comment[] = []

export function useComments(thread: string) {
  const { session } = useSession()
  const q = useQuery({ queryKey: keys.comments(thread), queryFn: () => commentsApi.list(thread), enabled: !!session })
  return {
    comments: q.data ?? none,
    add: useAction((c: Parameters<typeof commentsApi.add>[0]) => commentsApi.add(c)),
    setResolved: useAction(commentsApi.setResolved),
    remove: useAction(commentsApi.remove),
  }
}
