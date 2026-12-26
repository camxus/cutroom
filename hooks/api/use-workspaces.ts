'use client'
import { useQuery } from '@tanstack/react-query'
import { workspacesApi } from '@/lib/api/workspacesApi'
import type { Billing, Workspace, WorkspaceManager } from '@/lib/types'
import { keys } from './query-keys'
import { useAction } from './use-action'
import { useSession } from './use-auth'

const none: Workspace[] = []
const noManagers: WorkspaceManager[] = []

export function useWorkspaces() {
  const { session, loading } = useSession()
  const q = useQuery({ queryKey: keys.workspaces, queryFn: workspacesApi.list, enabled: !!session })
  return { workspaces: q.data ?? none, loading: loading || (!!session && q.isPending) }
}
export function useManagers() {
  const { session } = useSession()
  const q = useQuery({ queryKey: keys.managers, queryFn: workspacesApi.managers, enabled: !!session })
  return { managers: q.data ?? noManagers, loading: !!session && q.isPending }
}
export const useManagerActions = () => ({ add: useAction(workspacesApi.addManager), remove: useAction(workspacesApi.removeManager) })

export const useCreateWorkspace = () => useAction(workspacesApi.create)
export const useUpdateWorkspace = () => useAction(workspacesApi.update)

export const useDeleteWorkspace = () => useAction(workspacesApi.remove)
export const useTransferWorkspace = () => useAction(workspacesApi.transfer)

export function useBilling(workspaceId: string) {
  const q = useQuery({ queryKey: keys.billing(workspaceId), queryFn: () => workspacesApi.billing(workspaceId), enabled: !!workspaceId })
  const save = useAction((b: Billing) => workspacesApi.saveBilling(workspaceId, b))
  return { billing: q.data, save }
}
