/** Keeps uploaded files in IndexedDB, because blob: addresses stop working when the app closes. */
import type { Asset } from './types'
import { load, save, dataKey } from './persist'
import { enqueue } from './upload-queue'

function run<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((done, fail) => {
    const open = indexedDB.open('cutroom', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('files')
    open.onerror = () => fail(open.error)
    open.onsuccess = () => {
      const tx = open.result.transaction('files', mode)
      const req = op(tx.objectStore('files'))
      tx.oncomplete = () => { open.result.close(); done(req.result) }
      tx.onabort = () => { open.result.close(); fail(tx.error) }
    }
  })
}

const kept = new Set<string>()

/** Reads a file in pieces so progress can be shown, then saves it. */
async function store(url: string, size: number, onProgress: (percent: number) => void) {
  const res = await fetch(url)
  const reader = res.body!.getReader()
  const parts: BlobPart[] = []
  let loaded = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    loaded += value.byteLength
    if (size) onProgress(Math.min(95, Math.round((loaded / size) * 95))) // the last 5% is the save itself
  }
  await run('readwrite', (s) => s.put(new Blob(parts, { type: res.headers.get('content-type') ?? '' }), url))
}

/** Queues every new file. With S3 or Supabase Storage, the upload request replaces store(). */
export function keepFiles(assets: Asset[]) {
  for (const a of assets) {
    for (const url of [a.url, a.poster]) {
      if (!url?.startsWith('blob:') || kept.has(url)) continue
      kept.add(url)
      enqueue({ id: url, name: a.name, run: (onProgress) => store(url, a.sizeBytes ?? 0, onProgress) })
    }
  }
}

/** Gives saved files fresh addresses. Call once, before the stores read saved data. */
export async function restoreFiles() {
  const assets = load<Asset[]>(dataKey('assets'), [])
  const fresh = new Map<string, string>()
  for (const a of assets) {
    for (const k of ['url', 'poster'] as const) {
      const old = a[k]
      if (!old?.startsWith('blob:')) continue
      if (!fresh.has(old)) {
        const blob = await run<Blob | undefined>('readonly', (s) => s.get(old))
        if (!blob) continue
        const next = URL.createObjectURL(blob)
        await run('readwrite', (s) => s.put(blob, next))
        fresh.set(old, next)
        kept.add(next)
      }
      a[k] = fresh.get(old)!
    }
  }
  if (!fresh.size) return
  save(dataKey('assets'), assets)
  for (const old of fresh.keys()) await run('readwrite', (s) => s.delete(old))
}
