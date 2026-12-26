'use client'
import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { projectsApi } from '@/lib/api/projectsApi'
import type { Project } from '@/lib/types'
import { keys } from './query-keys'
import { useAction } from './use-action'
import { useSession } from './use-auth'

const none: Project[] = []

/** Every workspace has a General project that holds jobs with no project. */
export const generalId = (ws: string) => `${ws}-general`

export function useProjects(workspaceId?: string) {
  const { session } = useSession()
  const q = useQuery({ queryKey: keys.projects, queryFn: projectsApi.list, enabled: !!session })
  const all = q.data ?? none
  const projects = React.useMemo(() => (workspaceId === undefined ? all : all.filter((p) => p.workspaceId === workspaceId)), [all, workspaceId])
  return { projects, loading: !!session && q.isPending }
}

export function useProjectActions() {
  return {
    create: useAction(projectsApi.create),
    update: useAction(projectsApi.update),
    remove: useAction(projectsApi.remove),
    setVisibility: useAction(projectsApi.setVisibility),
    setRevoked: useAction(projectsApi.setRevoked),
    newToken: useAction(projectsApi.newToken),
    invite: useAction(projectsApi.invite),
    uninvite: useAction(projectsApi.uninvite),
  }
}
