import type { Recurrence, Repeat } from '@/lib/types'
import { all, supabase, unwrap } from './client'
import type { JobDraft } from './jobsApi'

export const recurrencesApi = {
  /** Owners only; everyone else gets an empty list. */
  list: async (): Promise<Recurrence[]> =>
    (await all((a, b) => supabase().from('recurrences').select('id, workspace_id, project_id, title, every, start_date').order('created_at').order('id').range(a, b)))
      .map((r) => ({ id: r.id, workspaceId: r.workspace_id, projectId: r.project_id, title: r.title, every: r.every, startDate: r.start_date })),
  /** Saves the schedule and returns its first job. `draft.dueDate` is the first delivery date. */
  create: async (workspaceId: string, projectId: string, draft: JobDraft, every: Repeat) => {
    const [first] = unwrap(await supabase().rpc('create_recurrence', {
      p_ws: workspaceId, p_project: projectId, p_title: draft.title, p_description: draft.description, p_type: draft.type ?? null,
      p_priority: draft.priority, p_assets: draft.assetIds, p_every: every, p_start: draft.dueDate,
    })) as { job_id: string; job_key: string }[]
    return { id: first.job_id, key: first.job_key }
  },
  stop: async (id: string) => {
    const rows = unwrap(await supabase().from('recurrences').delete().eq('id', id).select('id'))
    if (!rows?.length) throw new Error('Only the workspace owner can stop a recurring job.')
  },
}
