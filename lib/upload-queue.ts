import * as React from 'react'

export type Kind = 'upload' | 'download'
export type Upload = { kind: Kind; id: string; name: string; percent: number; status: 'waiting' | 'uploading' | 'done' | 'failed'; retry: () => void; error?: string; discard?: () => void }
export const BATCH_SIZE = 5
type Job = { kind?: Kind; id: string; name: string; discard?: () => void; run: (onProgress: (percent: number) => void) => Promise<void> }

let items: Upload[] = []
const subs = new Set<() => void>()
const set = (next: Upload[]) => { items = next; subs.forEach((f) => f()) }
const patch = (id: string, p: Partial<Upload>) => set(items.map((u) => (u.id === id ? { ...u, ...p } : u)))
// Downloads use the same list and panel, with their own queue so uploads never hold them up.
const waiting: Record<Kind, Job[]> = { upload: [], download: [] }
const running: Record<Kind, number> = { upload: 0, download: 0 }

function pump(kind: Kind) {
  while (running[kind] < BATCH_SIZE && waiting[kind].length) {
    const job = waiting[kind].shift()!
    running[kind]++
    patch(job.id, { status: 'uploading', percent: 0, error: undefined })
    job.run((percent) => patch(job.id, { percent }))
      .then(() => patch(job.id, { status: 'done', percent: 100 }), (e: unknown) => patch(job.id, { status: 'failed', error: e instanceof Error ? e.message : undefined }))
      .finally(() => { running[kind]--; pump(kind) })
  }
}

export function enqueue(job: Job) {
  const kind = job.kind ?? 'upload'
  // A second click while a file is still on its way does nothing.
  if (items.some((u) => u.id === job.id && (u.status === 'waiting' || u.status === 'uploading'))) return
  const start = () => { waiting[kind].push(job); patch(job.id, { status: 'waiting', percent: 0 }); pump(kind) }
  set([...items.filter((u) => u.id !== job.id), { kind, id: job.id, name: job.name, percent: 0, status: 'waiting', retry: start, discard: job.discard }])
  start()
}
/** Closing also gives up on failed uploads. */
export const clearTransfers = (kind: Kind) => {
  items.filter((u) => u.kind === kind && u.status === 'failed').forEach((u) => u.discard?.())
  set(items.filter((u) => u.kind !== kind || u.status === 'waiting' || u.status === 'uploading'))
}
export const useUploads = () => React.useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => items, () => items)
