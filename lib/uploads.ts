import type { Asset, AssetScope } from './types'
import { detectLinkProvider, kindFromFile, uid } from './job-utils'

interface AssetContext {
  workspaceId: string
  scope: AssetScope
  jobId?: string
  revision?: number
  uploadedBy: string
  category?: string
}

export function fileToAsset(file: File, ctx: AssetContext): Asset {
  const kind = kindFromFile(file)
  return {
    id: uid('ast'),
    workspaceId: ctx.workspaceId,
    scope: ctx.scope,
    jobId: ctx.jobId,
    revision: ctx.revision,
    category: ctx.category,
    name: file.name,
    kind,
    mime: file.type,
    sizeBytes: file.size,
    url: URL.createObjectURL(file),
    excerpt: kind === 'document' ? `${file.name}\n\nUploaded document. Download to view the full file.` : undefined,
    uploadedBy: ctx.uploadedBy,
    uploadedAt: new Date().toISOString(),
  }
}

export function linkToAsset(url: string, name: string, ctx: AssetContext): Asset {
  return {
    id: uid('ast'),
    workspaceId: ctx.workspaceId,
    scope: ctx.scope,
    jobId: ctx.jobId,
    category: ctx.category,
    name: name.trim() || url,
    kind: 'link',
    url,
    linkProvider: detectLinkProvider(url) ?? undefined,
    uploadedBy: ctx.uploadedBy,
    uploadedAt: new Date().toISOString(),
  }
}

export function isValidUrl(value: string) {
  try {
    const u = new URL(value)
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}
