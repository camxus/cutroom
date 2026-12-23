'use client'
import * as React from 'react'
import type { Access, Role, Workspace } from '@/lib/types'
import { useSession } from './use-auth'
import { useProjects } from './use-projects'

/** An owner can preview the client's screens. This changes what is shown, never what the database allows. */
let preview: 'manager' | 'client' | null = null
const subs = new Set<() => void>()
const setPreview = (v: typeof preview) => { preview = v; subs.forEach((f) => f()) }

export function useRole() {
  const { session } = useSession()
  const chosen = React.useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => preview, () => null)
  const role: Role = !session ? 'public' : session.manager ? (chosen ?? 'manager') : 'client'
  return { role, viewAs: setPreview }
}

/** Rows only come back for owners and invited people, so the database has already decided who is in. */
export function useAccess() {
  const { session } = useSession()
  const { role } = useRole()
  const { projects } = useProjects()
  const accessFor = React.useCallback(
    (ws: Workspace): Access => (!session ? 'sign_in' : ws.ownerId === session.id && role === 'manager' ? 'manage' : 'contribute'),
    [session, role]
  )
  const accessForProject = React.useCallback(
    (ws: Workspace, projectId: string): Access => {
      const p = projects.find((x) => x.id === projectId && x.workspaceId === ws.id)
      if (!session) return 'sign_in'
      return p ? accessFor(ws) : 'none'
    },
    [session, projects, accessFor]
  )
  return { accessFor, accessForProject }
}
