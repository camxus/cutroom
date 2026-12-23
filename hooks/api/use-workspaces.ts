'use client'
import { useQuery } from '@tanstack/react-query'
import { workspacesApi } from '@/lib/api/workspacesApi'
import type { Billing, Workspace } from '@/lib/types'
import { keys } from './query-keys'
import { useAction } from './use-action'
import { useSession } from './use-auth'

const none: Workspace[] = []

export function useWorkspaces() {
  const { session, loading } = useSession()
  const q = useQuery({ queryKey: keys.workspaces, queryFn: workspacesApi.list, enabled: !!session })
  return { workspaces: q.data ?? none, loading: loading || (!!session && q.isPending) }
}
export const useCreateWorkspace = () => useAction(workspacesApi.create)
export const useUpdateWorkspace = () => useAction(workspacesApi.update)

export function useBilling(workspaceId: string) {
  const q = useQuery({ queryKey: keys.billing(workspaceId), queryFn: () => workspacesApi.billing(workspaceId), enabled: !!workspaceId })
  const save = useAction((b: Billing) => workspacesApi.saveBilling(workspaceId, b))
  return { billing: q.data, save }
}
