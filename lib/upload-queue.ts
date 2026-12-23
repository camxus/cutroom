import * as React from 'react'

export type Upload = { id: string; name: string; percent: number; status: 'waiting' | 'uploading' | 'done' | 'failed'; retry: () => void; error?: string; discard?: () => void }
export const BATCH_SIZE = 5
type Job = { id: string; name: string; discard?: () => void; run: (onProgress: (percent: number) => void) => Promise<void> }

let items: Upload[] = []
const subs = new Set<() => void>()
const set = (next: Upload[]) => { items = next; subs.forEach((f) => f()) }
const patch = (id: string, p: Partial<Upload>) => set(items.map((u) => (u.id === id ? { ...u, ...p } : u)))
const waiting: Job[] = []
let running = 0

function pump() {
  while (running < BATCH_SIZE && waiting.length) {
    const job = waiting.shift()!
    running++
    patch(job.id, { status: 'uploading', percent: 0, error: undefined })
    job.run((percent) => patch(job.id, { percent }))
      .then(() => patch(job.id, { status: 'done', percent: 100 }), (e: unknown) => patch(job.id, { status: 'failed', error: e instanceof Error ? e.message : undefined }))
      .finally(() => { running--; pump() })
  }
}

export function enqueue(job: Job) {
  const start = () => { waiting.push(job); patch(job.id, { status: 'waiting', percent: 0 }); pump() }
  set([...items.filter((u) => u.id !== job.id), { id: job.id, name: job.name, percent: 0, status: 'waiting', retry: start, discard: job.discard }])
  start()
}
/** Closing also gives up on failed uploads. */
export const clearUploads = () => {
  items.filter((u) => u.status === 'failed').forEach((u) => u.discard?.())
  set(items.filter((u) => u.status === 'waiting' || u.status === 'uploading'))
}
export const useUploads = () => React.useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => items, () => items)
