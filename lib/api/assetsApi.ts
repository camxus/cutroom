import type { Asset, AssetScope } from '@/lib/types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL } from '@/lib/env'
import { detectLinkProvider, kindFromFile } from '@/lib/job-utils'
import { queryClient } from '@/lib/query-client'
import { enqueue } from '@/lib/upload-queue'
import { all, newId, supabase, unwrap, type Row } from './client'
import { toAsset } from './map'

export interface AssetContext { workspaceId: string; scope: AssetScope; jobId?: string; revision?: number; category?: string }
export type NewAsset = AssetContext & ({ file: File } | { link: { url: string; name: string } })

/** Where a Master Bucket file goes when no folder was chosen. */
export function autoFolder(name: string, kind: Asset['kind']) {
  if (/logo/i.test(name)) return 'Logos'
  return { audio: 'Music', video: 'Videos', photo: 'Photos', link: 'Links', document: 'Documents' }[kind]
}

export function isValidUrl(value: string) {
  try { return ['https:', 'http:'].includes(new URL(value).protocol) } catch { return false }
}

const HOUR = 3600
const cache = new Map<string, { url: string; until: number }>()

/** Temporary file addresses. Reused while valid, so a refetch does not restart a playing video. */
export async function sign(client: SupabaseClient, rows: Row[]) {
  const now = Date.now()
  const out: Record<string, string> = {}
  const missing: string[] = []
  for (const { path } of rows) {
    if (!path) continue
    const hit = cache.get(path)
    if (hit && hit.until > now) out[path] = hit.url
    else missing.push(path)
  }
  for (let i = 0; i < missing.length; i += 500) {
    const { data } = await client.storage.from('files').createSignedUrls(missing.slice(i, i + 500), 6 * HOUR)
    for (const s of data ?? []) {
      if (!s.path || !s.signedUrl) continue
      out[s.path] = s.signedUrl
      cache.set(s.path, { url: s.signedUrl, until: now + 5 * HOUR * 1000 })
    }
  }
  return out
}

/** XMLHttpRequest rather than the Supabase client, which cannot report progress. */
async function send(path: string, file: File, onProgress: (percent: number) => void) {
  const token = (await supabase().auth.getSession()).data.session?.access_token
  if (!token) throw new Error('Sign in again to upload.')
  const body = new FormData()
  body.append('cacheControl', '3600')
  body.append('', file)
  await new Promise<void>((done, fail) => {
    const xhr = new XMLHttpRequest()
    // A connection that stops moving is reported instead of hanging at 0%.
    let stalled: ReturnType<typeof setTimeout>
    const watch = () => { clearTimeout(stalled); stalled = setTimeout(() => xhr.abort(), 90_000) }
    const end = (error?: string) => { clearTimeout(stalled); if (error) fail(new Error(error)); else done() }
    xhr.open('POST', `${SUPABASE_URL}/storage/v1/object/files/${path.split('/').map(encodeURIComponent).join('/')}`)
    xhr.setRequestHeader('apikey', SUPABASE_KEY)
    xhr.setRequestHeader('authorization', `Bearer ${token}`)
    if (xhr.upload) xhr.upload.onprogress = (e) => { watch(); if (e.lengthComputable) onProgress(Math.min(99, Math.floor((e.loaded / e.total) * 100))) }
    // "Duplicate" means an earlier try arrived; confirm_upload then checks its size.
    xhr.onload = () => end(xhr.status < 300 || /duplicate/i.test(xhr.responseText) ? undefined : message(xhr.responseText, xhr.status))
    xhr.onerror = () => end('The connection was lost.')
    xhr.onabort = () => end('The upload stalled.')
    watch()
    xhr.send(body)
  })
}

function message(response: string, status: number) {
  if (status === 413 || /maximum allowed size/i.test(response)) return 'Storage refused this file as too large. Raise the file size limit in Supabase Storage settings.'
  try { return (JSON.parse(response) as { message?: string }).message ?? `Upload failed (${status}).` } catch { return `Upload failed (${status}).` }
}

/** Done only when the database has checked that Storage holds the whole file. */
function upload(id: string, path: string, file: File) {
  return new Promise<void>((done, fail) => {
    enqueue({
      id,
      name: file.name,
      discard: () => { void supabase().rpc('discard_upload', { p_asset: id }).then(() => {}) },
      run: async (onProgress) => {
        try {
          await send(path, file, onProgress)
          unwrap(await supabase().rpc('confirm_upload', { p_asset: id }))
        } catch (error) {
          fail(new Error(`${file.name}: ${(error as Error).message}`))
          throw error
        }
        done()
        void queryClient.invalidateQueries({ queryKey: ['db'] })
      },
    })
  })
}

export const assetsApi = {
  list: async (): Promise<Asset[]> => {
    const rows = await all((a, b) => supabase().from('assets').select('*').eq('ready', true).order('uploaded_at', { ascending: false }).order('id').range(a, b))
    const signed = await sign(supabase(), rows)
    return rows.map((r) => toAsset(r, signed))
  },
  /** Records the files, attaches them to their jobs, then uploads. Resolves when every file is stored. */
  add: async (items: NewAsset[]) => {
    const made = items.map((item) => {
      const id = newId('ast')
      const base = { id, workspace_id: item.workspaceId, scope: item.scope, job_id: item.jobId ?? null, revision: item.revision ?? null, category: item.category ?? null }
      if ('link' in item) {
        const { url, name } = item.link
        if (item.scope === 'master') base.category ??= autoFolder(name, 'link')
        return { row: { ...base, name: name.trim() || url, kind: 'link', url, path: null, link_provider: detectLinkProvider(url) ?? null, mime: null, size_bytes: null } }
      }
      const { file } = item
      if (item.scope === 'master') base.category ??= autoFolder(file.name, kindFromFile(file))
      const safe = file.name.normalize('NFKD').replace(/[^A-Za-z0-9._-]+/g, '_').slice(-120) || 'file'
      return { file, row: { ...base, name: file.name.slice(0, 500), kind: kindFromFile(file), url: null, path: `${item.workspaceId}/${id}/${safe}`, link_provider: null, mime: file.type || null, size_bytes: file.size } }
    })
    if (!made.length) return []
    unwrap(await supabase().from('assets').insert(made.map((m) => m.row)))
    // Links are usable at once. Files are attached to their job by confirm_upload.
    const links = new Map<string, string[]>()
    for (const { file, row } of made) if (!file && row.job_id) links.set(row.job_id, [...(links.get(row.job_id) ?? []), row.id])
    for (const [job, ids] of links) await assetsApi.link(job, ids)
    await Promise.all(made.map((m) => (m.file ? upload(m.row.id, m.row.path!, m.file) : undefined)))
    return made.map((m) => m.row.id)
  },
  folders: async (): Promise<{ workspaceId: string; name: string }[]> =>
    (await all((a, b) => supabase().from('asset_folders').select('*').order('workspace_id').order('name').range(a, b))).map((r) => ({ workspaceId: r.workspace_id, name: r.name })),
  addFolder: async (workspaceId: string, name: string) => void unwrap(await supabase().from('asset_folders').insert({ workspace_id: workspaceId, name: name.trim() })),
  removeFolder: async (workspaceId: string, name: string) => void unwrap(await supabase().from('asset_folders').delete().eq('workspace_id', workspaceId).eq('name', name)),
  move: async (ids: string[], folder: string) => void unwrap(await supabase().rpc('move_assets', { p_ids: ids, p_folder: folder })),
  link: async (jobId: string, ids: string[]) => void unwrap(await supabase().rpc('link_assets', { p_job: jobId, p_ids: ids })),
  unlink: async (jobId: string, assetId: string) => void unwrap(await supabase().rpc('unlink_asset', { p_job: jobId, p_asset: assetId })),
  remove: async (ids: string[]) => {
    const paths = (unwrap(await supabase().rpc('delete_assets', { p_ids: ids })) ?? []) as string[]
    if (paths.length) unwrap(await supabase().storage.from('files').remove(paths))
  },
}
