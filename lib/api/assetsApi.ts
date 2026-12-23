import type { Asset, AssetScope } from '@/lib/types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { detectLinkProvider, kindFromFile } from '@/lib/job-utils'
import { queryClient } from '@/lib/query-client'
import { enqueue } from '@/lib/upload-queue'
import { all, newId, supabase, unwrap, type Row } from './client'
import { toAsset } from './map'

export interface AssetContext { workspaceId: string; scope: AssetScope; jobId?: string; revision?: number; category?: string }
export type NewAsset = AssetContext & ({ file: File } | { link: { url: string; name: string } })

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

/** Shows progress in the upload sidebar, which can also retry a failure. */
function upload(id: string, path: string, file: File) {
  return new Promise<void>((done, fail) => {
    enqueue({
      id,
      name: file.name,
      run: async () => {
        const { error } = await supabase().storage.from('files').upload(path, file, { contentType: file.type || undefined })
        if (error) { fail(new Error(`${file.name}: ${error.message}`)); throw error }
        done()
        void queryClient.invalidateQueries({ queryKey: ['db'] })
      },
    })
  })
}

export const assetsApi = {
  list: async (): Promise<Asset[]> => {
    const rows = await all((a, b) => supabase().from('assets').select('*').order('uploaded_at', { ascending: false }).order('id').range(a, b))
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
        return { row: { ...base, name: name.trim() || url, kind: 'link', url, path: null, link_provider: detectLinkProvider(url) ?? null, mime: null, size_bytes: null } }
      }
      const { file } = item
      const safe = file.name.normalize('NFKD').replace(/[^A-Za-z0-9._-]+/g, '_').slice(-120) || 'file'
      return { file, row: { ...base, name: file.name.slice(0, 500), kind: kindFromFile(file), url: null, path: `${item.workspaceId}/${id}/${safe}`, link_provider: null, mime: file.type || null, size_bytes: file.size } }
    })
    if (!made.length) return []
    unwrap(await supabase().from('assets').insert(made.map((m) => m.row)))
    const byJob = new Map<string, string[]>()
    for (const { row } of made) if (row.job_id) byJob.set(row.job_id, [...(byJob.get(row.job_id) ?? []), row.id])
    for (const [job, ids] of byJob) await assetsApi.link(job, ids)
    void queryClient.invalidateQueries({ queryKey: ['db'] }) // list the files while they upload
    await Promise.all(made.map((m) => (m.file ? upload(m.row.id, m.row.path!, m.file) : undefined)))
    return made.map((m) => m.row.id)
  },
  link: async (jobId: string, ids: string[]) => void unwrap(await supabase().rpc('link_assets', { p_job: jobId, p_ids: ids })),
  unlink: async (jobId: string, assetId: string) => void unwrap(await supabase().rpc('unlink_asset', { p_job: jobId, p_asset: assetId })),
  remove: async (ids: string[]) => {
    const paths = (unwrap(await supabase().rpc('delete_assets', { p_ids: ids })) ?? []) as string[]
    if (paths.length) unwrap(await supabase().storage.from('files').remove(paths))
  },
}
