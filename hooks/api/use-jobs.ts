'use client'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { jobsApi, type JobRow } from '@/lib/api/jobsApi'
import { USE_MOCKS } from '@/lib/env'
import { INITIAL_JOBS } from '@/lib/mock-data'
import type { JobStatus } from '@/lib/types'
import { keys } from './query-keys'

let mock: JobRow[] = INITIAL_JOBS.map((j) => ({ id: j.id, workspace_id: j.workspaceId, key: j.key, title: j.title, description: j.description, status: j.status, revision: j.revision }))

export function useJobs(workspaceId: string) {
  const qc = useQueryClient()
  const key = keys.jobs(workspaceId)
  const list = useQuery({ queryKey: key, queryFn: () => (USE_MOCKS ? mock.filter((j) => j.workspace_id === workspaceId) : jobsApi.list(workspaceId)) })
  const setStatus = useMutation({
    mutationFn: async ({ ids, status }: { ids: string[]; status: JobStatus }) => {
      if (!USE_MOCKS) return jobsApi.setStatus(ids, status)
      mock = mock.map((j) => (ids.includes(j.id) ? { ...j, status } : j))
    },
    onMutate: async ({ ids, status }) => {
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<JobRow[]>(key)
      qc.setQueryData<JobRow[]>(key, (rows) => rows?.map((j) => (ids.includes(j.id) ? { ...j, status } : j)))
      return { previous }
    },
    onError: (e, _v, ctx) => { qc.setQueryData(key, ctx?.previous); toast.error(e.message) },
    onSuccess: () => toast.success('Status updated'),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  })
  return { list, setStatus }
}
