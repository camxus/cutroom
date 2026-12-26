import { toast } from 'sonner'
import { openExternal, saveFile } from './native'
import type { Asset } from './types'
import { enqueue } from './upload-queue'

/** XMLHttpRequest, as for uploads, so progress can be reported. */
function read(url: string, size: number | undefined, onProgress: (percent: number) => void) {
  return new Promise<ArrayBuffer>((done, fail) => {
    const xhr = new XMLHttpRequest()
    // A connection that stops moving is reported instead of hanging.
    let stalled: ReturnType<typeof setTimeout>
    const watch = () => { clearTimeout(stalled); stalled = setTimeout(() => xhr.abort(), 90_000) }
    const end = (error?: string) => { clearTimeout(stalled); if (error) fail(new Error(error)); else done(xhr.response) }
    xhr.open('GET', url)
    xhr.responseType = 'arraybuffer'
    xhr.onprogress = (e) => {
      watch()
      const total = e.lengthComputable ? e.total : size
      if (total) onProgress(Math.min(99, Math.floor((e.loaded / total) * 100)))
    }
    // Without this check an expired link would be saved as the file.
    xhr.onload = () => end(xhr.status < 300 ? undefined : `Download failed (${xhr.status}).`)
    xhr.onerror = () => end('The connection was lost.')
    xhr.onabort = () => end('The download stalled.')
    watch()
    xhr.send()
  })
}

export function downloadAsset(asset: Asset) {
  if (asset.kind === 'link') return void openExternal(asset.url!)
  enqueue({
    kind: 'download',
    id: `download-${asset.id}`,
    name: asset.name,
    run: async (onProgress) => {
      try {
        const data = asset.url ? await read(asset.url, asset.sizeBytes, onProgress) : (new TextEncoder().encode(asset.excerpt ?? asset.name).buffer as ArrayBuffer)
        await saveFile(asset.name, data)
      } catch (error) {
        // The panel shows why; the toast also reaches a screen reader inside an open dialog.
        toast.error(`Could not save ${asset.name}`)
        throw error
      }
    },
  })
}

export function downloadMany(assets: Asset[]) {
  for (const a of assets) if (a.kind !== 'link') downloadAsset(a)
}

/** For public pages: the browser saves straight from storage, without loading the file into memory first. */
export function downloadPublicAsset(asset: Asset) {
  if (asset.kind === 'link' && asset.url) return void openExternal(asset.url)
  if (!asset.url) return void toast.error('This file is not available.')
  // Storage names the download when asked; the `download` attribute is ignored across origins.
  void openExternal(`${asset.url}&download=${encodeURIComponent(asset.name)}`)
}
