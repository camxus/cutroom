export type Role = 'manager' | 'client' | 'public'

export type JobStatus =
  | 'requested'
  | 'todo'
  | 'editing'
  | 'for_review'
  | 'changes_requested'
  | 'approved'

export type Priority = 'low' | 'medium' | 'high' | 'urgent'

export type AssetKind = 'video' | 'audio' | 'document' | 'photo' | 'link'

export type AssetScope = 'master' | 'job' | 'deliverable'

export interface Asset {
  id: string
  workspaceId: string
  scope: AssetScope
  jobId?: string
  revision?: number
  name: string
  kind: AssetKind
  sizeBytes?: number
  url: string
  poster?: string
  mime?: string
  durationSec?: number
  pages?: number
  excerpt?: string
  linkProvider?: string
  category?: string
  uploadedBy: string
  uploadedAt: string
}

export interface ClientDecision {
  type: 'approved' | 'changes_requested'
  by: string
  at: string
  note?: string
}

export interface Revision {
  number: number
  submittedAt: string
  submittedBy: string
  fileIds: string[]
  note?: string
  decision?: ClientDecision
}

export interface ActivityEntry {
  id: string
  at: string
  by: string
  text: string
}

export type RevisionLimitOverride =
  | { type: 'count'; value: number; reason?: string }
  | { type: 'unlimited'; reason?: string }

export interface ExtraRevisionRequest {
  by: string
  at: string
  note: string
  status: 'pending' | 'granted' | 'declined'
}

export interface Job {
  id: string
  workspaceId: string
  projectId?: string
  type?: string
  estimateDays?: number
  key: string
  title: string
  description: string
  status: JobStatus
  priority: Priority
  /** Shown as "Delivered by". */
  dueDate: string
  /** Created by a schedule. */
  recurring?: boolean
  createdBy: string
  createdByRole: Role
  createdAt: string
  updatedAt: string
  assignee?: string
  revision: number
  limitOverride: RevisionLimitOverride | null
  extraGranted: number
  extraRequest?: ExtraRevisionRequest
  requestDecision?: 'accepted' | 'declined'
  assetIds: string[]
  revisions: Revision[]
  activity: ActivityEntry[]
}

export interface Invite {
  email: string
  name?: string
  invitedAt: string
}

export interface ShareSettings {
  visibility: 'public' | 'private'
  token: string
  revoked: boolean
  invites: Invite[]
}

export interface Workspace {
  id: string
  ownerId?: string
  name: string
  client: string
  key: string
  description: string
  defaultRevisionLimit: number
  nextJobNumber: number
  createdAt: string
}

export interface Project {
  id: string
  workspaceId: string
  number: number
  name: string
  downpayment: number
  downpaymentPaid: boolean
  paid: boolean
  description?: string
  notes?: string
  jobTypes?: JobType[]
  expressType?: 'percent' | 'flat'
  expressValue?: number
  currency?: string
  publicSlug?: string
  sharing: ShareSettings
  updates?: { at: string; text: string }[]
}

export type Repeat = 'week' | '2weeks' | 'month'
export interface Recurrence { id: string; workspaceId: string; projectId: string; title: string; every: Repeat; startDate: string }

export interface JobType { id: string; name: string; price?: number; days: number }

export interface WorkspaceManager { workspaceId: string; email: string; invitedAt: string }

export interface Billing { name: string; address: string; email: string; payment: string }

export interface Comment {
  id: string
  thread: string
  rev: number
  t: number | null
  author?: string
  by: string
  text: string
  resolved: boolean
  internal: boolean
  parent?: string
  createdAt: string
}

export interface Activity {
  id: string
  workspaceId: string
  actorId?: string
  actor: string
  type: string
  text: string
  href: string
  assetId?: string
  commentId?: string
  t?: number
  at: string
  read: boolean
}

export type Access = 'none' | 'revoked' | 'sign_in' | 'view' | 'contribute' | 'manage'

export interface Person {
  name: string
  email: string
}
