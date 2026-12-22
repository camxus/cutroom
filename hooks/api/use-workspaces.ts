'use client'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { workspacesApi, type WorkspaceRow } from '@/lib/api/workspacesApi'
import { USE_MOCKS } from '@/lib/env'
import { INITIAL_WORKSPACES } from '@/lib/mock-data'
import { keys } from './query-keys'

let mock: WorkspaceRow[] = INITIAL_WORKSPACES.map((w) => ({ id: w.id, name: w.name, client: w.client, key: w.key, default_revision_limit: w.defaultRevisionLimit }))

export function useWorkspaces() {
  const qc = useQueryClient()
  const list = useQuery({ queryKey: keys.workspaces, queryFn: () => (USE_MOCKS ? mock : workspacesApi.list()) })
  const create = useMutation({
    mutationFn: async (input: { name: string; client: string; key: string }) => {
      if (!USE_MOCKS) return workspacesApi.create(input)
      const row = { ...input, id: crypto.randomUUID(), default_revision_limit: 3 }
      mock = [...mock, row]
      return row
    },
    onSuccess: () => { toast.success('Workspace created'); qc.invalidateQueries({ queryKey: keys.workspaces }) },
    onError: (e) => toast.error(e.message),
  })
  return { list, create }
}
