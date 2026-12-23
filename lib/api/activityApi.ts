import type { Activity } from '@/lib/types'
import { supabase, unwrap, type Row } from './client'

/** The database writes activity itself; the app only reads it and marks it read. */
export const activityApi = {
  list: async (): Promise<Activity[]> => {
    const rows = (unwrap(await supabase().from('activity').select('*, activity_reads(user_id)').order('at', { ascending: false }).limit(200)) ?? []) as Row[]
    return rows.map((r) => ({
      id: r.id, workspaceId: r.workspace_id, actorId: r.actor_id, actor: r.actor_name, type: r.type, text: r.text, href: r.href,
      assetId: r.asset_id ?? undefined, commentId: r.comment_id ?? undefined, t: r.t ?? undefined, at: r.at, read: r.activity_reads.length > 0,
    }))
  },
  markRead: async (ids: string[]) =>
    void unwrap(await supabase().from('activity_reads').upsert(ids.map((activity_id) => ({ activity_id })), { onConflict: 'activity_id,user_id', ignoreDuplicates: true })),
}
