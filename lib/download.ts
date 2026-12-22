import { toast } from 'sonner'
import { openExternal, saveFile } from './native'
import type { Asset } from './types'

export async function downloadAsset(asset: Asset) {
  if (asset.kind === 'link') return openExternal(asset.url!)
  try {
    const data = asset.url ? await (await fetch(asset.url)).arrayBuffer() : new TextEncoder().encode(asset.excerpt ?? asset.name).buffer
    await saveFile(asset.name, data as ArrayBuffer)
  } catch {
    toast.error(`Could not save ${asset.name}`)
  }
}

export async function downloadMany(assets: Asset[]) {
  for (const a of assets) if (a.kind !== 'link') await downloadAsset(a) // one Save panel at a time
}
