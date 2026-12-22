import type { Activity } from './activity'
import { INITIAL_ASSETS, INITIAL_JOBS } from './mock-data'

/** One example of every activity type, linked to the sample workspace. */
export function mockActivity(): Activity[] {
  const ws = 'ws_nwc'
  const job = INITIAL_JOBS.find((j) => j.workspaceId === ws)!
  const asset = INITIAL_ASSETS.find((a) => a.workspaceId === ws && a.scope === 'deliverable' && a.kind === 'video') ?? INITIAL_ASSETS.find((a) => a.workspaceId === ws && a.kind === 'video')!
  const thread = `${asset.jobId ?? asset.id}4`
  const at = `/job?ws=${ws}&job=${job.id}`, project = `/project?ws=${ws}&id=${ws}-general`, tab = (t: string) => `/w?ws=${ws}&tab=${t}`
  const file = asset.scope === 'deliverable' ? `/deliverables?ws=${ws}` : `/job?ws=${ws}&job=${asset.jobId}`
  const comment = { assetId: asset.id, commentId: thread, t: 11 }
  const rows: [string, string, string, Partial<Activity>?][] = [
    ['comment.created', `commented on ${asset.name}: 00:11 Hold this shot longer?`, file, comment],
    ['comment.replied', `replied on ${asset.name}: Will do.`, file, comment],
    ['comment.resolved', `resolved a comment on ${asset.name}`, file, comment],
    ['comment.reopened', `reopened a comment on ${asset.name}`, file, comment],
    ['asset.added', `added ${asset.name}`, file, { assetId: asset.id }],
    ['asset.linked', `linked a file to ${job.key}`, at], ['asset.removed', `removed a file from ${job.key}`, at],
    ['job.requested', 'requested a new job', tab('jobs')], ['job.created', `created ${job.key} ${job.title}`, at],
    ['job.updated', `updated ${job.key}`, at], ['job.status_changed', `changed the status of ${job.key}`, at],
    ['job.moved', `moved ${job.key} to another project`, at], ['job.removed', 'removed a job', tab('jobs')],
    ['revision.submitted', `submitted a revision of ${job.key}`, at], ['revision.approved', `approved ${job.key}`, at],
    ['revision.changes_requested', `requested changes on ${job.key}`, at],
    ['extra_revision.changed', `asked for an extra revision on ${job.key}`, at], ['limit.changed', `changed the revision limit on ${job.key}`, at],
    ['project.created', 'created a project', tab('projects')], ['project.updated', 'updated a project', project],
    ['project.update_posted', 'posted a project update', project], ['payment.updated', 'recorded a payment', project],
    ['workspace.updated', 'updated workspace settings', tab('settings')], ['sharing.changed', 'changed sharing', project],
    ['billing.updated', 'updated invoice details', tab('settings')],
  ]
  return rows.map(([type, text, href, extra], i) => ({
    id: `mock-${type}`, workspaceId: ws, actor: 'Sam Rivera (sample)', type, entity: type, text, href, audience: 'all',
    at: new Date(Date.now() - (i + 1) * 3_600_000).toISOString(), readBy: i > 7 ? ['manager'] : [], ...extra,
  }))
}
