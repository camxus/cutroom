'use client'
import * as React from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { useAssets } from '@/hooks/api/use-assets'
import { useSession } from '@/hooks/api/use-auth'
import { usePreview } from './preview-context'

/**
 * Keeps `?asset=<id>` in step with the preview dialog, and opens the dialog when a page is visited with it.
 * `t` (seconds) and `comment` may come with it, as from an activity notification.
 */
export function usePreviewLink() {
  const { state, open } = usePreview()
  const { session, loading: signingIn } = useSession()
  const { assets, loading } = useAssets()
  const pathname = usePathname()
  const param = useSearchParams().get('asset')
  const current = state?.ids[state.index]
  // The address value already dealt with. One that differs is still waiting to be opened.
  const seen = React.useRef<string | null>(null)
  // Links copied before this used #asset=.
  const [old] = React.useState(() => new URLSearchParams(window.location.hash.slice(1)))
  const oldDone = React.useRef(false)

  React.useEffect(() => {
    const legacy = !param && !oldDone.current ? old.get('asset') : null
    const id = param ?? legacy
    if (!id) { seen.current = null; return }
    // Signed out, or files still on their way: try again when that changes.
    if (id === seen.current || signingIn || !session || loading) return
    seen.current = param
    oldDone.current = true
    const asset = assets.find((a) => a.id === id)
    if (!asset) {
      toast.error('That file is not available')
      const url = new URL(window.location.href)
      url.searchParams.delete('asset')
      window.history.replaceState(null, '', url)
      return
    }
    if (id === current) return
    // Previous and next move through the same bucket.
    const bucket = assets.filter((a) => a.workspaceId === asset.workspaceId && a.scope === asset.scope && (a.scope === 'master' || a.jobId === asset.jobId))
    if (asset.scope === 'master') bucket.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))
    const q = legacy ? old : new URLSearchParams(window.location.search)
    open(bucket.map((a) => a.id), id, q.has('t') ? Number(q.get('t')) : undefined, q.get('comment') ?? undefined)
  }, [param, assets, loading, signingIn, session]) // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    const url = new URL(window.location.href)
    const shown = url.searchParams.get('asset')
    // Do not wipe a link that has not been opened yet.
    if (!current && shown !== seen.current) return
    seen.current = current ?? null
    if (shown === (current ?? null)) return
    for (const key of ['asset', 't', 'comment']) url.searchParams.delete(key)
    if (current) url.searchParams.set('asset', current)
    if (url.hash.startsWith('#asset=')) url.hash = ''
    // Replaced, not pushed, so Back still leaves the page.
    window.history.replaceState(null, '', url)
  }, [current, pathname])
}
