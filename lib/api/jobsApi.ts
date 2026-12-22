import type { JobStatus } from '@/lib/types'
import { supabase, unwrap } from './client'

export interface JobRow { id: string; workspace_id: string; key: string; title: string; description: string; status: JobStatus; revision: number }

export const jobsApi = {
  list: async (workspaceId: string) =>
    unwrap(await supabase().from('jobs').select('*').eq('workspace_id', workspaceId).order('created_at')) as JobRow[],
  create: async (workspaceId: string, title: string, description = '') =>
    unwrap(await supabase().rpc('create_job', { ws: workspaceId, p_title: title, p_description: description })) as JobRow,
  setStatus: async (ids: string[], status: JobStatus) => {
    const rows = unwrap(await supabase().from('jobs').update({ status }).in('id', ids).select('id'))
    if (rows?.length !== ids.length) throw new Error('You do not have permission to change this status.')
  },
  review: async (id: string, approve: boolean, note?: string) =>
    unwrap(await supabase().rpc('review_job', { p_job: id, p_approve: approve, p_note: note })) as JobRow,
}
