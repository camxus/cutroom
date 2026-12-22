import type { AssetKind, Job, JobStatus, Priority, Workspace } from './types'

export const STATUS_ORDER: JobStatus[] = [
  'requested',
  'todo',
  'editing',
  'for_review',
  'changes_requested',
  'approved',
]

export const STATUS_LABEL: Record<JobStatus, string> = {
  requested: 'Pending',
  todo: 'To Do',
  editing: 'Editing',
  for_review: 'For Review',
  changes_requested: 'Changes Requested',
  approved: 'Approved',
}

export const STATUS_VARIANT: Record<
  JobStatus,
  'outline' | 'neutral' | 'info' | 'warning' | 'danger' | 'success'
> = {
  requested: 'outline',
  todo: 'neutral',
  editing: 'info',
  for_review: 'warning',
  changes_requested: 'danger',
  approved: 'success',
}

export const PRIORITY_LABEL: Record<Priority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
}

export const KIND_LABEL: Record<AssetKind, string> = {
  video: 'Video',
  audio: 'Audio',
  document: 'Document',
  photo: 'Photo',
  link: 'Link',
}

export function effectiveLimit(job: Job, ws: Workspace): number | null {
  if (job.limitOverride?.type === 'unlimited') return null
  const base =
    job.limitOverride?.type === 'count'
      ? job.limitOverride.value
      : ws.defaultRevisionLimit
  return base + job.extraGranted
}

export function hasExemption(job: Job) {
  return job.limitOverride !== null || job.extraGranted > 0
}

export function revisionText(job: Job, ws: Workspace) {
  if (job.status === 'approved') return `Rev ${job.revision}`
  const limit = effectiveLimit(job, ws)
  return `Rev ${job.revision} of ${limit === null ? '∞' : limit}`
}

export function atRevisionLimit(job: Job, ws: Workspace) {
  const limit = effectiveLimit(job, ws)
  return limit !== null && job.revision >= limit
}

export function formatBytes(bytes?: number) {
  if (!bytes && bytes !== 0) return '—'
  const units = ['B', 'KB', 'MB', 'GB']
  let i = 0
  let n = bytes
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024
    i++
  }
  return `${n.toFixed(n < 10 && i > 0 ? 1 : 0)} ${units[i]}`
}

export function formatDuration(sec?: number) {
  if (!sec) return ''
  const m = Math.floor(sec / 60)
  const s = Math.round(sec % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

const dateFmt = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})
const dateTimeFmt = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

export function formatDate(iso?: string) {
  if (!iso) return '—'
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
  return Number.isNaN(d.getTime()) ? '—' : dateFmt.format(d)
}

export function formatDateTime(iso?: string) {
  if (!iso) return '—'
  return dateTimeFmt.format(new Date(iso))
}

export function kindFromFile(file: File): AssetKind {
  if (file.type.startsWith('video/')) return 'video'
  if (file.type.startsWith('audio/') || /\.(mp3|wav|m4a|aac|flac|ogg|aiff?)$/i.test(file.name)) return 'audio'
  if (file.type.startsWith('image/')) return 'photo'
  if (/\.(mp4|mov|m4v|webm|mkv|avi|mxf)$/i.test(file.name)) return 'video'
  if (/\.(png|jpe?g|gif|webp|heic|tiff?)$/i.test(file.name)) return 'photo'
  return 'document'
}

export function isVideoFile(file: File) {
  return kindFromFile(file) === 'video'
}

export function titleFromFilename(name: string) {
  const base = name.replace(/\.[^.]+$/, '')
  const spaced = base.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

export function detectLinkProvider(url: string) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '')
    if (host.includes('drive.google') || host.includes('docs.google'))
      return 'Google Drive'
    if (host.includes('dropbox')) return 'Dropbox'
    if (host.includes('youtube') || host === 'youtu.be') return 'YouTube'
    if (host.includes('vimeo')) return 'Vimeo'
    if (host.includes('frame.io')) return 'Frame.io'
    if (host.includes('wetransfer')) return 'WeTransfer'
    if (host.includes('box.com')) return 'Box'
    return host
  } catch {
    return null
  }
}

export function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`
}

export function newToken() {
  return Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 8)
}
