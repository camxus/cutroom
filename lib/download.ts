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

/** For public pages: the browser saves straight from storage, without loading the file into memory first. */
export function downloadPublicAsset(asset: Asset) {
  if (asset.kind === 'link' && asset.url) return void openExternal(asset.url)
  if (!asset.url) return void toast.error('This file is not available.')
  // Storage names the download when asked; the `download` attribute is ignored across origins.
  void openExternal(`${asset.url}&download=${encodeURIComponent(asset.name)}`)
}
