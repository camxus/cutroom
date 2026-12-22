'use client'
import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Bell, ChevronRight, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { usePreview } from '@/components/preview/preview-context'
import { markRead, readAll, useActivity, type Activity } from '@/lib/activity'
import { load } from '@/lib/persist'
import { useStore } from '@/lib/store'

export function HeaderMenu() {
  const { role, session, clientEmail, actorName, visibleWorkspaces, accessFor, accessForProject, jobs, assets } = useStore()
  const router = useRouter()
  const preview = usePreview()
  const entries = useActivity()
  const [open, setOpen] = React.useState(false)
  const [unreadOnly, setUnreadOnly] = React.useState(false)
  const me = role === 'manager' ? 'manager' : (clientEmail ?? role)
  const mine = entries.filter((a) => {
    const ws = visibleWorkspaces.find((w) => w.id === a.workspaceId)
    const access = ws && accessFor(ws)
    if (!ws || !access || a.actor === actorName) return false
    if (access === 'manage') return true
    // Clients only hear about jobs, files and projects they can open.
    const q = new URLSearchParams(a.href.split('?')[1])
    const job = q.get('job'), project = a.href.startsWith('/project?') ? q.get('id') : null
    if (job && !jobs.some((j) => j.id === job)) return false
    if (project && accessForProject(ws, project) !== 'contribute') return false
    if (a.assetId && !assets.some((x) => x.id === a.assetId)) return false
    return access === 'contribute' && a.audience === 'all'
  })
  const muted = load<string[]>('muted', [])
  const shown = mine.filter((a) => !muted.includes(a.type.split('.')[0].replace('extra_revision', 'revision')))
  const unread = shown.filter((a) => !a.readBy.includes(me))
  const go = (a: Activity) => {
    markRead(a.id, me); setOpen(false)
    const asset = assets.find((x) => x.id === a.assetId)
    const hash = asset ? `#asset=${asset.id}${a.t === undefined ? '' : `&t=${a.t}`}${a.commentId ? `&comment=${a.commentId}` : ''}` : ''
    router.push(a.href + hash)
    if (asset) preview.open([asset.id], asset.id, a.t, a.commentId)
  }
  // A copied link with #asset= opens the same dialog on load.
  React.useEffect(() => {
    const q = new URLSearchParams(location.hash.slice(1))
    const id = q.get('asset')
    const asset = assets.find((x) => x.id === id)
    const ws = visibleWorkspaces.find((w) => w.id === asset?.workspaceId)
    if (asset && ws) preview.open([asset.id], asset.id, q.has('t') ? Number(q.get('t')) : undefined, q.get('comment') ?? undefined)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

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
            <Button size="sm" variant="ghost" disabled={!unread.length} onClick={() => readAll(unread.map((a) => a.id), me)}>Mark all as read</Button>
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {(unreadOnly ? unread : shown).map((a) => {
              const fresh = !a.readBy.includes(me)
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
