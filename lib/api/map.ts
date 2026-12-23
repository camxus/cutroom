/** Database rows to app types. */
import type { Asset, Comment, Job, Project, Revision, Workspace } from '@/lib/types'
import type { Row } from './client'

export const toWorkspace = (r: Row): Workspace => ({
  id: r.id,
  ownerId: r.owner_id,
  name: r.name,
  client: r.client,
  key: r.key,
  description: r.description ?? '',
  defaultRevisionLimit: r.default_revision_limit,
  nextJobNumber: r.next_job_number ?? 1,
  createdAt: r.created_at ?? '',
})

export const toProject = (r: Row): Project => ({
  id: r.id,
  workspaceId: r.workspace_id,
  number: r.number,
  name: r.name,
  rate: Number(r.rate ?? 0),
  downpayment: Number(r.downpayment ?? 0),
  downpaymentPaid: !!r.downpayment_paid,
  paid: !!r.paid,
  description: r.description ?? '',
  notes: r.notes ?? '',
  delivery: r.delivery ?? undefined,
  typePrices: r.type_prices ?? undefined,
  expressType: r.express_type ?? undefined,
  expressValue: r.express_value === null || r.express_value === undefined ? undefined : Number(r.express_value),
  currency: r.currency ?? undefined,
  publicSlug: r.public_slug ?? undefined,
  updates: r.updates ?? [],
  sharing: {
    visibility: r.visibility ?? 'public',
    token: r.share_token ?? '',
    revoked: !!r.revoked,
    invites: (r.project_invites ?? []).map((i: Row) => ({ email: i.email, name: i.name ?? undefined, invitedAt: i.invited_at })),
  },
})

const toRevision = (r: Row): Revision => ({
  number: r.number,
  submittedAt: r.submitted_at,
  submittedBy: r.submitted_by_name,
  fileIds: r.file_ids ?? [],
  note: r.note ?? undefined,
  decision: r.decision ? { type: r.decision, by: r.decision_by_name ?? '', at: r.decision_at, note: r.decision_note ?? undefined } : undefined,
})

export function toJob(r: Row): Job {
  const extra = (r.extra_requests ?? []).filter((x: Row) => x.shown).sort((a: Row, b: Row) => b.at.localeCompare(a.at))[0]
  return {
    id: r.id,
    workspaceId: r.workspace_id,
    projectId: r.project_id,
    key: r.key,
    title: r.title,
    description: r.description ?? '',
    status: r.status,
    priority: r.priority,
    type: r.type ?? undefined,
    estimateDays: r.estimate_days === null || r.estimate_days === undefined ? undefined : Number(r.estimate_days),
    dueDate: r.due_date ?? '',
    createdBy: r.created_by_name,
    createdByRole: r.created_by_role,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    assignee: r.assignee ?? undefined,
    revision: r.revision,
    limitOverride: r.limit_override ?? null,
    extraGranted: r.extra_granted,
    extraRequest: extra ? { by: extra.requested_by_name, at: extra.at, note: extra.note, status: extra.status } : undefined,
    requestDecision: r.request_decision ?? undefined,
    assetIds: r.asset_ids ?? [],
    revisions: [...(r.revisions ?? [])].sort((a, b) => a.number - b.number).map(toRevision),
    activity: [...(r.job_log ?? [])].sort((a, b) => b.at.localeCompare(a.at)).map((l) => ({ id: l.id, at: l.at, by: l.by_name, text: l.text })),
  }
}

export const toAsset = (r: Row, signed: Record<string, string>): Asset => ({
  id: r.id,
  workspaceId: r.workspace_id,
  scope: r.scope,
  jobId: r.job_id ?? undefined,
  revision: r.revision ?? undefined,
  name: r.name,
  kind: r.kind,
  sizeBytes: r.size_bytes ?? undefined,
  url: r.kind === 'link' ? r.url : (signed[r.path] ?? ''),
  mime: r.mime ?? undefined,
  durationSec: r.duration_sec ?? undefined,
  pages: r.pages ?? undefined,
  excerpt: r.excerpt ?? undefined,
  linkProvider: r.link_provider ?? undefined,
  category: r.category ?? undefined,
  uploadedBy: r.uploaded_by_name ?? '',
  uploadedAt: r.uploaded_at,
})

export const toComment = (r: Row): Comment => ({
  id: r.id,
  thread: r.thread,
  rev: r.rev,
  t: r.t === null ? null : Number(r.t),
  author: r.author,
  by: r.by_name,
  text: r.body,
  resolved: r.resolved,
  internal: r.internal,
  parent: r.parent ?? undefined,
  createdAt: r.created_at,
})
