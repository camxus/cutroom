'use client'
import { AudioLines, MoreHorizontal } from 'lucide-react'
import { PlayerControls } from '@/components/preview/player-controls'
import * as React from 'react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ConfirmDialog } from '@/components/workspace/confirm-dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Stamped, stampClass, tc } from '@/components/stamped'
import { useComments } from '@/hooks/api/use-comments'
import { useSession } from '@/hooks/api/use-auth'
import { useAccess } from '@/hooks/api/use-access'
import { useWorkspaces } from '@/hooks/api/use-workspaces'
import type { Asset, Comment } from '@/lib/types'

type C = Comment

const FILTERS: Record<string, string> = { all: 'All', open: 'Open', resolved: 'Resolved' }

export function WithComments({ asset, start, focus, media, onError, children }: { asset: Asset; start?: number; focus?: string; media?: React.ReactNode; onError: () => void; children: React.ReactNode }) {
  const { session } = useSession()
  const { workspaces } = useWorkspaces()
  const { accessFor } = useAccess()
  const playable = asset.kind === 'video' || asset.kind === 'audio'
  const job = playable ? (asset.jobId ?? asset.id) : asset.id
  const topRev = Math.max(1, asset.revision ?? 1)
  const [rev, setRev] = React.useState(topRev)
  const { comments: list, add, setResolved, remove } = useComments(job)
  React.useEffect(() => { if (start !== undefined && video.current) video.current.currentTime = start }, [start])

  const video = React.useRef<HTMLVideoElement>(null)
  const box = React.useRef<HTMLTextAreaElement>(null)
  const [text, setText] = React.useState('')
  const [at, setAt] = React.useState<number | null>(null)
  const [reply, setReply] = React.useState<string>()
  const [filter, setFilter] = React.useState('all')
  const [internal, setInternal] = React.useState(false)
  const [sel, setSel] = React.useState<string>()
  const fromBar = React.useRef(false)
  const [doomed, setDoomed] = React.useState<C>()

  const ws = workspaces.find((w) => w.id === asset.workspaceId)
  const manager = !!ws && accessFor(ws) === 'manage'
  const canSee = !!session
  const visible = list.filter((c) => c.thread === job && (manager || !c.internal))
  const roots = visible.filter((c) => !c.parent).sort((a, b) => (a.t ?? -1) - (b.t ?? -1))
  const match = (c: C) => filter === 'all' || (filter === 'resolved') === !!c.resolved
  const here = roots.filter((c) => c.rev === rev && match(c))
  const carried = roots.filter((c) => c.rev < rev && !c.resolved && filter !== 'resolved')

  const markers = roots.filter((c) => c.rev === rev && c.t !== null).map((c) => ({ id: c.id, t: c.t!, label: `${c.by}: ${c.text}`, resolved: c.resolved }))
  const pick = (id: string) => {
    const c = roots.find((x) => x.id === id)
    if (!c) return
    if (!match(c)) setFilter('all')
    // On narrow screens the list sits under the video, so scrolling to the comment would hide the player.
    fromBar.current = c.id !== sel && !window.matchMedia('(min-width: 1024px)').matches
    jump(c)
  }
  const capture = () => { if (video.current) { video.current.pause(); setAt(video.current.currentTime) } }
  const seek = (t: number) => { if (video.current) { video.current.pause(); video.current.currentTime = t } }
  const jump = (c: C) => {
    setSel(c.id)
    if (video.current && c.t !== null) { video.current.pause(); video.current.currentTime = c.t }
  }
  const revItems: Record<string, string> = Object.fromEntries(Array.from({ length: topRev }, (_, i) => [String(i + 1), `Rev ${i + 1}`]))
  // Scroll after render, so a comment hidden by the filter is there to scroll to.
  React.useEffect(() => {
    if (sel && !fromBar.current) document.getElementById(`comment-${sel}`)?.scrollIntoView({ block: 'nearest' })
    fromBar.current = false
  }, [sel])
  React.useEffect(() => {
    if (!reply) return
    const cancel = (e: PointerEvent) => {
      if ((e.target as Element).closest(`#comment-${CSS.escape(reply)}, [data-composer]`)) return
      setReply(undefined); setText(''); setAt(null)
    }
    document.addEventListener('pointerdown', cancel, true)
    return () => document.removeEventListener('pointerdown', cancel, true)
  }, [reply])
  React.useEffect(() => {
    const c = list.find((x) => x.id === focus)
    if (!c) return
    setRev(c.rev); setFilter('all'); setSel(c.parent ?? c.id)
  }, [focus, list.length])
  const post = () => {
    if (!text.trim()) return
    const p = roots.find((c) => c.id === reply)
    const draft = text
    setText(''); setAt(null); setReply(undefined)
    // The text comes back if it could not be saved.
    add({ thread: job, rev: p?.rev ?? rev, t: p ? p.t : at, text: draft.trim(), parent: p?.id, internal: p?.internal || (manager && internal) }).then((ok) => ok === undefined && setText(draft))
  }

  React.useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (!canSee || e.key.toLowerCase() !== 'c' || e.metaKey || e.ctrlKey || el.closest('input:not([type=range]),textarea,select,[contenteditable]')) return
      e.preventDefault(); box.current?.focus()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [canSee])

  const mine = (c: C) => manager || c.author === session?.id
  const menu = (c: C) => mine(c) && (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="icon-sm" variant="ghost" className="ml-auto shrink-0 max-md:size-11" aria-label={`More actions for ${c.parent ? 'reply' : 'comment'} by ${c.by}`} />}><MoreHorizontal /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-32">
        <DropdownMenuItem variant="destructive" onClick={() => setDoomed(c)}>Delete</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
  const destroy = () => {
    if (!doomed) return
    if (reply === doomed.id) { setReply(undefined); setText(''); setAt(null) }
    void remove(doomed.id)
  }

  const row = (c: C) => (
    <li key={c.id} id={`comment-${c.id}`} className={`min-w-0 rounded-[3px] border p-2 wrap-anywhere ${sel === c.id ? 'border-yellow-400 bg-yellow-50' : ''}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {c.t !== null && <button type="button" onClick={() => jump(c)} className={stampClass}>{tc(c.t)}</button>}
        <span>{c.by}</span>{c.rev !== rev && <span>from Rev {c.rev}</span>}{c.internal && <span>Internal</span>}{c.resolved && <span>Resolved</span>}
        {menu(c)}
      </div>
      <p className="py-1 whitespace-pre-wrap"><Stamped links text={c.text} onSeek={playable ? seek : undefined} files={[]} /></p>
      {visible.filter((r) => r.parent === c.id).map((r) => (
        <div key={r.id} className="ml-3 flex items-start gap-1 border-l-2 pl-2">
          <p className="min-w-0 flex-1 whitespace-pre-wrap"><b>{r.by}</b> <Stamped links text={r.text} onSeek={playable ? seek : undefined} files={[]} /></p>
          {menu(r)}
        </div>
      ))}
      <div className="flex gap-1">
        <Button size="sm" variant="ghost" onClick={() => { setReply(c.id); box.current?.focus() }}>Reply</Button>
        {mine(c) && <Button size="sm" variant="ghost" onClick={() => setResolved(c.id, !c.resolved)}>{c.resolved ? 'Reopen' : 'Resolve'}</Button>}
      </div>
    </li>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <div className="flex min-w-0 shrink-0 flex-col justify-center-safe bg-secondary lg:flex-1 lg:shrink lg:overflow-auto">
        {playable ? <>
          {/* The video fits this box whatever its shape, so upright clips are not cropped. */}
          <div className={asset.kind === 'audio' ? 'contents' : 'relative min-h-0 flex-1 bg-foreground max-lg:h-[45dvh] max-lg:flex-none'}>
            <video ref={video} src={asset.url} poster={asset.poster} playsInline preload="metadata" onError={onError}
              onLoadedMetadata={(e) => { if (start !== undefined) e.currentTarget.currentTime = start }}
              onClick={(e) => (e.currentTarget.paused ? void e.currentTarget.play().catch(() => {}) : e.currentTarget.pause())}
              className={asset.kind === 'audio' ? 'sr-only' : 'absolute inset-0 size-full object-contain'} />
          </div>
          {asset.kind === 'audio' && <AudioLines className="mx-auto my-8 size-16 text-primary" aria-hidden="true" />}<PlayerControls key={asset.id} media={video} video={asset.kind === 'video'} markers={markers} selected={sel} onMarker={pick} /></> : media}
      </div>
      <aside aria-label="Comments" className="w-full min-w-0 shrink-0 border-l lg:w-96 lg:overflow-x-hidden lg:overflow-y-auto">
      {canSee && (
        <div className="flex flex-col gap-2 p-3 text-sm">
          <div className="flex flex-wrap gap-2">
            <Select value={String(rev)} items={revItems} onValueChange={(v) => v && setRev(Number(v))}>
              <SelectTrigger className="h-8 w-28" aria-label="Comment revision"><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(revItems).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={filter} items={FILTERS} onValueChange={(v) => v && setFilter(String(v))}>
              <SelectTrigger className="h-8 w-32" aria-label="Filter comments"><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(FILTERS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
            </Select>
            <span className="self-center text-muted-foreground">{roots.filter((c) => !c.resolved).length} open</span>
          </div>
          <div data-composer className="flex flex-col gap-2">
          <Textarea ref={box} value={text} onChange={(e) => setText(e.target.value)} aria-label="Comment" placeholder={reply ? 'Write a reply' : 'Add a comment (press C)'}
            onFocus={() => !reply && at === null && capture()}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) post(); if (e.key === 'Escape') { e.stopPropagation(); setText(''); setAt(null); setReply(undefined); e.currentTarget.blur() } }} />
          <div className="flex flex-wrap items-center gap-2">
            {!reply && at !== null && <Button size="sm" variant="outline" onClick={() => setAt(null)} title="Make this a general comment">{tc(at)} ✕</Button>}
            {manager && !reply && <label className="flex items-center gap-1"><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />Internal</label>}
            <Button size="sm" className="ml-auto" onClick={post} disabled={!text.trim()}>{reply ? 'Reply' : 'Comment'}</Button>
          </div>
          </div>
          <ul className="flex flex-col gap-2">{here.map(row)}</ul>
          {carried.length > 0 && <><h3 className="font-semibold">Carried over</h3><ul className="flex flex-col gap-2">{carried.map(row)}</ul></>}
        </div>
      )}
        {children}
      </aside>
      <ConfirmDialog open={!!doomed} onClose={() => setDoomed(undefined)} destructive action="Delete" onConfirm={destroy}
        title={doomed?.parent ? 'Delete reply?' : 'Delete comment?'}
        description={!doomed?.parent && list.some((r) => r.parent === doomed?.id) ? 'This also deletes all its replies. This cannot be undone.' : 'This cannot be undone.'} />
    </div>
  )
}
