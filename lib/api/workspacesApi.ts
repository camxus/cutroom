import { supabase, unwrap } from './client'

export interface WorkspaceRow { id: string; name: string; client: string; key: string; default_revision_limit: number }

export const workspacesApi = {
  list: async () => unwrap(await supabase().from('workspaces').select('*').order('created_at')) as WorkspaceRow[],
  create: async (input: { name: string; client: string; key: string }) =>
    unwrap(await supabase().from('workspaces').insert(input).select().single()) as WorkspaceRow,
  invite: async (workspaceId: string, email: string) => {
    unwrap(await supabase().from('invites').insert({ workspace_id: workspaceId, email: email.trim().toLowerCase() }))
  },
}
