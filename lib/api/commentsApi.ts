import { all, newId, supabase, unwrap } from './client'
import { toComment } from './map'

export const commentsApi = {
  /** `thread` is a job id, or an asset id for a file outside a job. */
  list: async (thread: string) => (await all((a, b) => supabase().from('comments').select('*').eq('thread', thread).order('created_at').order('id').range(a, b))).map(toComment),
  add: async (c: { thread: string; rev: number; t: number | null; text: string; internal: boolean; parent?: string }) =>
    void unwrap(await supabase().from('comments').insert({ id: newId('cmt'), thread: c.thread, rev: c.rev, t: c.t, body: c.text, internal: c.internal, parent: c.parent ?? null })),
  setResolved: async (id: string, resolved: boolean) => {
    const rows = unwrap(await supabase().from('comments').update({ resolved }).eq('id', id).select('id'))
    if (!rows?.length) throw new Error('You cannot change this comment.')
  },
  /** Replies go with their comment. */
  remove: async (id: string) => {
    const rows = unwrap(await supabase().from('comments').delete().eq('id', id).select('id'))
    if (!rows?.length) throw new Error('You cannot delete this comment.')
  },
}
