'use client'
import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Bell, ChevronRight, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useActivity } from '@/hooks/api/use-activity'
import { useWorkspaces } from '@/hooks/api/use-workspaces'
import type { Activity } from '@/lib/types'
import { useAssets } from '@/hooks/api/use-assets'
import { useSession } from '@/hooks/api/use-auth'
import { useAccess, useRole } from '@/hooks/api/use-access'

export function HeaderMenu() {
  const { assets } = useAssets()
  const { session } = useSession()
  const { workspaces: visibleWorkspaces } = useWorkspaces()
  const router = useRouter()
  const { entries, markRead } = useActivity()
  const [open, setOpen] = React.useState(false)
  const [unreadOnly, setUnreadOnly] = React.useState(false)
  // The database returns only what this person may see.
  const mine = entries.filter((a) => a.actorId !== session?.id)
  const muted = session?.muted ?? []
  const shown = mine.filter((a) => !muted.includes(a.type.split('.')[0].replace('extra_revision', 'revision')))
  const unread = shown.filter((a) => !a.read)
  const go = (a: Activity) => {
    if (!a.read) markRead([a.id]); setOpen(false)
    const asset = assets.find((x) => x.id === a.assetId)
    if (!asset) return router.push(a.href)
    // The preview opens from the address once the page is there.
    const url = new URL(a.href, window.location.origin)
    url.searchParams.set('asset', asset.id)
    if (a.t !== undefined) url.searchParams.set('t', String(a.t))
    if (a.commentId) url.searchParams.set('comment', a.commentId)
    router.push(url.pathname + url.search + url.hash)
  }

  // Visitors have no activity and no account.
  if (!session) return null

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger render={<Button variant="ghost" size="icon-sm" className="relative" aria-label={`Activity, ${unread.length} unread`} />}>
          <Zap />
          {!!unread.length && <span className="absolute top-0.5 right-0.5 size-2 rounded-full bg-destructive" />}
        </PopoverTrigger>
        <PopoverContent align="end" className="w-96 gap-0 p-0">
          <div className="flex items-center gap-1 border-b p-2">
            <b className="mr-auto text-sm">Activity</b>
            {[false, true].map((u) => <Button key={String(u)} size="sm" variant={unreadOnly === u ? 'secondary' : 'ghost'} onClick={() => setUnreadOnly(u)}>{u ? 'Unread' : 'All'}</Button>)}
            <Button size="sm" variant="ghost" disabled={!unread.length} onClick={() => markRead(unread.map((a) => a.id))}>Mark all as read</Button>
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {(unreadOnly ? unread : shown).map((a) => {
              const fresh = !a.read
              return (
                <li key={a.id}>
                  <button type="button" onClick={() => go(a)} className={`group flex w-full items-center gap-2 border-b border-l-4 px-3 py-2 text-left text-sm hover:bg-secondary ${fresh ? 'border-l-primary bg-info-subtle' : 'border-l-transparent'}`}>
                    <span className="relative shrink-0" aria-hidden="true"><Bell className="size-4" />{fresh && <span className="absolute -top-1 -right-1 size-2 rounded-full bg-primary" />}</span>
                    <span className="flex min-w-0 flex-1 flex-col">
                    <span className="line-clamp-2 break-words"><b>{a.actor}</b> {a.text}</span>
                    <span className="text-xs text-muted-foreground">{fresh ? 'Unread · ' : ''}{new Date(a.at).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                    </span>
                    <ChevronRight aria-hidden="true" className="size-4 shrink-0 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
                  </button>
                </li>
              )
            })}
            {!(unreadOnly ? unread : shown).length && <li className="p-4 text-sm text-muted-foreground">No activity yet.</li>}
          </ul>
        </PopoverContent>
      </Popover>
    </>
  )
}
