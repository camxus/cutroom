/** The read-only view behind /p/<slug>. */
import { createClient } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL } from '@/lib/env'
import { supabase, unwrap, type Row } from './client'
import { sign } from './assetsApi'
import { toAsset, toComment, toJob, toProject, toWorkspace } from './map'

export const publicApi = {
  /** null when the link is unknown, private or revoked. */
  project: async (slug: string) => {
    const data = unwrap(await supabase().rpc('public_project', { p_slug: slug })) as Row | null
    if (!data) return null
    // Storage allows a download only when the request names the slug.
    const files = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'cutONE-public' },
      global: { headers: { 'x-public-slug': slug } },
    })
    const signed = await sign(files, data.assets)
    return {
      slug,
      member: data.member as boolean,
      workspace: toWorkspace(data.workspace),
      project: toProject(data.project),
      jobs: (data.jobs as Row[]).map(toJob),
      assets: (data.assets as Row[]).map((r) => toAsset(r, signed)),
      comments: (data.comments as Row[]).map(toComment),
    }
  },
}
export type PublicProject = NonNullable<Awaited<ReturnType<typeof publicApi.project>>>
