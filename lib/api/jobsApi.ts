import type { Job, JobStatus, Priority, RevisionLimitOverride } from '@/lib/types'
import { all, newId, supabase, unwrap } from './client'
import { toJob } from './map'

export interface JobDraft { title: string; description: string; dueDate: string; priority: Priority; type?: string; assetIds: string[]; projectId?: string }

/** Workflow changes are database functions, which check who is calling. */
const rpc = async <T = null>(fn: string, args: Record<string, unknown>) => unwrap(await supabase().rpc(fn, args)) as T

export const jobsApi = {
  list: async () => {
    // Creates any recurring jobs that have come into range since the last visit.
    unwrap(await supabase().rpc('run_recurrences'))
    return (await all((a, b) => supabase().from('jobs').select('*, revisions(*), extra_requests(*), job_log(*)').order('created_at', { ascending: false }).order('id').range(a, b))).map(toJob)
  },
  create: async (workspaceId: string, drafts: JobDraft[]) => {
    const rows = drafts.map((d) => ({ id: newId('job'), title: d.title, description: d.description, dueDate: d.dueDate, priority: d.priority, type: d.type, assetIds: d.assetIds, projectId: d.projectId }))
    const made = await rpc<{ id: string; key: string }[]>('create_jobs', { p_ws: workspaceId, p_jobs: rows })
    // In the order of the drafts.
    return rows.map((r) => ({ id: r.id, key: made.find((m) => m.id === r.id)!.key }))
  },
  duplicate: async (ids: string[], withAssets: boolean) =>
    (await rpc<{ id: string; key: string }[]>('duplicate_jobs', { p_ids: ids, p_new_ids: ids.map(() => newId('job')), p_with_assets: withAssets })).map((j) => ({ id: j.id, key: j.key })),
  remove: async (ids: string[]) => {
    const paths = (await rpc<string[] | null>('delete_jobs', { p_ids: ids })) ?? []
    if (paths.length) unwrap(await supabase().storage.from('files').remove(paths))
  },
  setStatus: (ids: string[], status: JobStatus) => rpc('set_job_status', { p_ids: ids, p_status: status }),
  update: (id: string, patch: Partial<Job>, log?: string) =>
    // undefined would be dropped from JSON; null clears the field.
    rpc('update_job', { p_id: id, p_patch: Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v ?? null])), p_log: log ?? null }),
  submitRevision: (id: string, fileIds: string[], note?: string) => rpc('submit_revision', { p_job: id, p_files: fileIds, p_note: note ?? null }),
  approve: (id: string) => rpc('approve_revision', { p_job: id }),
  requestChanges: (id: string, note: string) => rpc('request_changes', { p_job: id, p_note: note }),
  requestExtraRevision: (id: string, note: string) => rpc('request_extra_revision', { p_job: id, p_note: note }),
  resolveExtraRevision: (id: string, grant: boolean) => rpc('resolve_extra_revision', { p_job: id, p_grant: grant }),
  resolveRequest: (id: string, accept: boolean) => rpc('resolve_job_request', { p_job: id, p_accept: accept }),
  setLimitOverride: (id: string, override: RevisionLimitOverride | null) => rpc('set_limit_override', { p_job: id, p_override: override }),
}
