import type { Billing, Workspace, WorkspaceManager } from '@/lib/types'
import { all, newId, removeFiles, supabase, unwrap } from './client'
import { toWorkspace } from './map'

export const workspacesApi = {
  list: async () => (await all((a, b) => supabase().from('workspaces').select('*').order('created_at', { ascending: false }).range(a, b))).map(toWorkspace),
  create: async (v: { name: string; client: string; key: string; defaultRevisionLimit: number }) => {
    const id = newId('ws')
    unwrap(await supabase().rpc('create_workspace', { p_id: id, p_name: v.name, p_client: v.client, p_key: v.key, p_limit: v.defaultRevisionLimit }))
    return id
  },
  update: async (id: string, p: Partial<Workspace>) => {
    const row = { name: p.name, client: p.client, key: p.key, description: p.description, default_revision_limit: p.defaultRevisionLimit }
    const data = unwrap(await supabase().from('workspaces').update(row).eq('id', id).select('id'))
    if (!data?.length) throw new Error('Only the workspace owner can change these settings.')
  },
  remove: async (id: string) => removeFiles((unwrap(await supabase().rpc('delete_workspace', { p_ws: id })) ?? []) as string[]),
  transfer: async (id: string, email: string) => void unwrap(await supabase().rpc('transfer_workspace', { p_ws: id, p_email: email })),
  managers: async (): Promise<WorkspaceManager[]> =>
    (await all((a, b) => supabase().from('workspace_managers').select('*').order('workspace_id').order('email').range(a, b)))
      .map((r) => ({ workspaceId: r.workspace_id, email: r.email, invitedAt: r.invited_at })),
  addManager: async (workspaceId: string, email: string) => void unwrap(await supabase().from('workspace_managers').insert({ workspace_id: workspaceId, email: email.trim().toLowerCase() })),
  removeManager: async (workspaceId: string, email: string) => {
    const rows = unwrap(await supabase().from('workspace_managers').delete().eq('workspace_id', workspaceId).eq('email', email).select('email'))
    if (!rows?.length) throw new Error('Only the workspace owner can remove managers.')
  },
  billing: async (workspaceId: string): Promise<Billing> => {
    const row = unwrap(await supabase().from('billing').select('name, address, email, payment').eq('workspace_id', workspaceId).maybeSingle())
    return row ?? { name: '', address: '', email: '', payment: '' }
  },
  saveBilling: async (workspaceId: string, b: Billing) => {
    unwrap(await supabase().from('billing').upsert({ workspace_id: workspaceId, name: b.name, address: b.address, email: b.email, payment: b.payment }))
  },
}
