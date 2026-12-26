import type { Project } from '@/lib/types'
import { all, removeFiles, supabase, unwrap } from './client'
import { toProject } from './map'

/** Only the columns named in `p`. Sharing changes have their own calls below. */
function columns(p: Partial<Project>) {
  const map: Partial<Record<keyof Project, string>> = {
    number: 'number', name: 'name', description: 'description', notes: 'notes', downpayment: 'downpayment',
    downpaymentPaid: 'downpayment_paid', paid: 'paid', currency: 'currency', expressType: 'express_type', expressValue: 'express_value',
    jobTypes: 'job_types', updates: 'updates',
  }
  return Object.fromEntries(Object.entries(map).filter(([k]) => k in p).map(([k, col]) => [col, p[k as keyof Project] ?? null]))
}

const changed = async (q: PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>) => {
  if (!unwrap(await q)?.length) throw new Error('Only the workspace owner can change this project.')
}

export const projectsApi = {
  /** Only the projects the signed-in user owns or is invited to. */
  list: async () => (await all((a, b) => supabase().from('projects').select('*, project_invites(email, name, invited_at)').order('workspace_id').order('number').range(a, b))).map(toProject),
  create: async (workspaceId: string, p: Partial<Project> & { name: string; number: number }) => {
    const id = crypto.randomUUID()
    const row = Object.fromEntries(Object.entries(columns(p)).filter(([, v]) => v !== null))
    unwrap(await supabase().from('projects').insert({ ...row, id, workspace_id: workspaceId }))
    return id
  },
  update: (id: string, p: Partial<Project>) => changed(supabase().from('projects').update(columns(p)).eq('id', id).select('id')),
  remove: async (id: string) => removeFiles((unwrap(await supabase().rpc('delete_project', { p_id: id })) ?? []) as string[]),
  /** Publishing, or `newLink`, issues a new public slug and disables the old one. */
  setVisibility: async (id: string, visibility: 'public' | 'private', newLink = false) =>
    void unwrap(await supabase().rpc('set_project_visibility', { p_project: id, p_visibility: visibility, p_regenerate_slug: newLink })),
  setRevoked: (id: string, revoked: boolean) => changed(supabase().from('projects').update({ revoked }).eq('id', id).select('id')),
  newToken: async (id: string) => void unwrap(await supabase().rpc('regenerate_share_token', { p_project: id })),
  invite: async (projectId: string, email: string) => void unwrap(await supabase().from('project_invites').insert({ project_id: projectId, email: email.trim().toLowerCase() })),
  uninvite: async (projectId: string, email: string) => void unwrap(await supabase().from('project_invites').delete().eq('project_id', projectId).eq('email', email)),
  resolveShare: async (token: string) =>
    unwrap(await supabase().rpc('resolve_share', { p_token: token }).maybeSingle()) as { workspace_id: string; project_id: string; state: 'public' | 'private' | 'revoked' } | null,
}
