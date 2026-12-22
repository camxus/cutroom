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
  dueDate: string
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
  name: string
  client: string
  key: string
  description: string
  defaultRevisionLimit: number
  sharing: ShareSettings
  nextJobNumber: number
  createdAt: string
}

export interface Person {
  name: string
  email: string
}
