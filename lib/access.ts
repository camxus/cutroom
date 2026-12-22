import { projectSharing, type Project } from './projects'
import type { Role, Workspace } from './types'

export type Access = 'none' | 'revoked' | 'sign_in' | 'view' | 'contribute' | 'manage'

/** Sharing is set per project. */
export function projectAccess(role: Role, email: string | null, ws: Workspace, p: Project): Access {
  if (role === 'manager') return 'manage'
  const s = projectSharing(p, ws)
  if (role === 'public') return s.visibility === 'public' && !s.revoked ? 'view' : 'none'
  if (s.revoked) return 'revoked'
  const invited = !!email && s.invites.some((i) => i.email.toLowerCase() === email.toLowerCase())
  if (s.visibility === 'public') return invited ? 'contribute' : 'view'
  if (!email) return 'sign_in'
  return invited ? 'contribute' : 'none'
}

/** A client can open a workspace with the best access any one of its projects gives. */
export function workspaceAccess(role: Role, email: string | null, ws: Workspace, projects: Project[]): Access {
  if (role === 'manager') return 'manage'
  if (role === 'public') return 'none'
  const got = projects.map((p) => projectAccess(role, email, ws, p))
  return (['contribute', 'view', 'sign_in', 'none'] as const).find((a) => got.includes(a)) ?? 'revoked'
}
