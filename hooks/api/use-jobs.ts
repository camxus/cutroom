'use client'
import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { jobsApi, type JobDraft } from '@/lib/api/jobsApi'
import { isExpress } from '@/lib/express'
import type { Job } from '@/lib/types'
import { keys } from './query-keys'
import { useAction } from './use-action'
import { useSession } from './use-auth'
import { useProjects } from './use-projects'

export type { JobDraft }
const none: Job[] = []

export function useJobs(workspaceId?: string) {
  const { session } = useSession()
  const { projects } = useProjects()
  const q = useQuery({ queryKey: keys.jobs, queryFn: jobsApi.list, enabled: !!session })
  const jobs = React.useMemo(
    () =>
      (q.data ?? none)
        .filter((j) => workspaceId === undefined || j.workspaceId === workspaceId)
        // A job due sooner than its normal delivery time shows as high priority.
        .map((j) => ((j.priority === 'low' || j.priority === 'medium') && isExpress(j, projects.find((p) => p.id === j.projectId)?.jobTypes) ? { ...j, priority: 'high' as const } : j)),
    [q.data, projects, workspaceId]
  )
  return { jobs, loading: !!session && q.isPending }
}

export function useJobActions() {
  return {
    createJobs: useAction(jobsApi.create),
    duplicateJobs: useAction(jobsApi.duplicate),
    deleteJobs: useAction(jobsApi.remove),
    setStatus: useAction(jobsApi.setStatus),
    updateJob: useAction(jobsApi.update),
    submitRevision: useAction(jobsApi.submitRevision),
    approve: useAction(jobsApi.approve),
    requestChanges: useAction(jobsApi.requestChanges),
    requestExtraRevision: useAction(jobsApi.requestExtraRevision),
    resolveExtraRevision: useAction(jobsApi.resolveExtraRevision),
    resolveJobRequest: useAction(jobsApi.resolveRequest),
    setLimitOverride: useAction(jobsApi.setLimitOverride),
  }
}
