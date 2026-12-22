'use client'
import * as React from 'react'
import { useStore } from '@/lib/store'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Stamped, stampClass, tc } from '@/components/stamped'
import { load, save, dataKey } from '@/lib/persist'
import { USE_MOCKS } from '@/lib/env'
import type { Asset } from '@/lib/types'

type C = { id: string; job: string; rev: number; t: number | null; by: string; text: string; resolved?: boolean; internal?: boolean; parent?: string }

// In-memory store shared by every preview, so comments survive navigation.
let all: C[] = load(dataKey('comments'), [])
const seeded = new Set<string>()
const subs = new Set<() => void>()
const sub = (f: () => void) => (subs.add(f), () => void subs.delete(f))
const set = (next: C[]) => { all = next; save(dataKey('comments'), next); subs.forEach((f) => f()) }
function seed(job: string, rev: number) {
  if (!USE_MOCKS || seeded.has(job) || all.some((c) => c.job === job)) return
  seeded.add(job)
  const old = Math.max(1, rev - 1), now = Math.max(2, rev)
  set([...all,
    { id: job + 1, job, rev: old, t: 3, by: 'Client', text: 'Can the logo come in a beat earlier?' },
    { id: job + 2, job, rev: old, t: 8, by: 'Client', text: 'Music feels loud here.', resolved: true },
    { id: job + 3, job, rev: now, t: 5, by: 'Manager', text: 'Check the colour match on this cut.', internal: true },
    { id: job + 4, job, rev: now, t: 11, by: 'Client', text: 'Love this shot. Hold it a little longer?' },
    { id: job + 5, job, rev: now, t: 11, by: 'Manager', text: 'Will do.', parent: job + 4 },
  ])
}

const FILTERS: Record<string, string> = { all: 'All', open: 'Open', resolved: 'Resolved' }

export const useAllComments = () => React.useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => all, () => all)

export function WithComments({ asset, start, focus, media, onError, children }: { asset: Asset; start?: number; focus?: string; media?: React.ReactNode; onError: () => void; children: React.ReactNode }) {
  const { role, clientEmail } = useStore()
  const playable = asset.kind === 'video' || asset.kind === 'audio'
  const job = playable ? (asset.jobId ?? asset.id) : asset.id
  const topRev = Math.max(1, asset.revision ?? 1)
  const [rev, setRev] = React.useState(topRev)
  const list = React.useSyncExternalStore(sub, () => all, () => all)
  React.useEffect(() => { if (asset.kind === 'video') seed(job, topRev) }, [asset.kind, job, topRev])
  React.useEffect(() => { if (start !== undefined && video.current) video.current.currentTime = start }, [start])

  const video = React.useRef<HTMLVideoElement>(null)
  const box = React.useRef<HTMLTextAreaElement>(null)
  const [text, setText] = React.useState('')
  const [at, setAt] = React.useState<number | null>(null)
  const [reply, setReply] = React.useState<string>()
  const [filter, setFilter] = React.useState('all')
  const [internal, setInternal] = React.useState(false)
  const [dur, setDur] = React.useState(asset.durationSec ?? 0)
  const [sel, setSel] = React.useState<string>()

  const manager = role === 'manager'
  const canSee = manager || (role === 'client' && !!clientEmail)
  const me = manager ? 'Manager' : clientEmail ?? ''
  const visible = list.filter((c) => c.job === job && (manager || !c.internal))
  const roots = visible.filter((c) => !c.parent).sort((a, b) => (a.t ?? -1) - (b.t ?? -1))
  const match = (c: C) => filter === 'all' || (filter === 'resolved') === !!c.resolved
  const here = roots.filter((c) => c.rev === rev && match(c))
  const carried = roots.filter((c) => c.rev < rev && !c.resolved && filter !== 'resolved')

  const capture = () => { if (video.current) { video.current.pause(); setAt(video.current.currentTime) } }
  const seek = (t: number) => { if (video.current) { video.current.pause(); video.current.currentTime = t } }
  const jump = (c: C) => {
    setSel(c.id)
    if (video.current && c.t !== null) { video.current.pause(); video.current.currentTime = c.t }
  }
  const revItems: Record<string, string> = Object.fromEntries(Array.from({ length: topRev }, (_, i) => [String(i + 1), `Rev ${i + 1}`]))
  // Scroll after render, so a comment hidden by the filter is there to scroll to.
  React.useEffect(() => { if (sel) document.getElementById(`comment-${sel}`)?.scrollIntoView({ block: 'nearest' }) }, [sel])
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
    const c = all.find((x) => x.id === focus)
    if (!c) return
    setRev(c.rev); setFilter('all'); setSel(c.parent ?? c.id)
  }, [focus])
  const post = () => {
    if (!text.trim()) return
    const p = roots.find((c) => c.id === reply)
    set([...all, { id: crypto.randomUUID(), job, rev: p?.rev ?? rev, t: p ? p.t : at, by: me, text: text.trim(), parent: p?.id, internal: p?.internal || (manager && internal) }])
    setText(''); setAt(null); setReply(undefined)
  }

  React.useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (!canSee || e.key.toLowerCase() !== 'c' || e.metaKey || e.ctrlKey || el.closest('input,textarea,select,[contenteditable]')) return
      e.preventDefault(); box.current?.focus()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [canSee])

  const row = (c: C) => (
    <li key={c.id} id={`comment-${c.id}`} className={`rounded-[3px] border p-2 ${sel === c.id ? 'border-yellow-400 bg-yellow-50' : ''}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {c.t !== null && <button type="button" onClick={() => jump(c)} className={stampClass}>{tc(c.t)}</button>}
        <span>{c.by}</span>{c.rev !== rev && <span>from Rev {c.rev}</span>}{c.internal && <span>Internal</span>}{c.resolved && <span>Resolved</span>}
      </div>
      <p className="py-1 break-words"><Stamped text={c.text} onSeek={playable ? seek : undefined} files={[]} /></p>
      {visible.filter((r) => r.parent === c.id).map((r) => <p key={r.id} className="ml-3 border-l-2 pl-2"><b>{r.by}</b> <Stamped text={r.text} onSeek={playable ? seek : undefined} files={[]} /></p>)}
      <div className="flex gap-1">
        <Button size="sm" variant="ghost" onClick={() => { setReply(c.id); box.current?.focus() }}>Reply</Button>
        {(manager || c.by === me) && <Button size="sm" variant="ghost" onClick={() => set(all.map((x) => (x.id === c.id ? { ...x, resolved: !x.resolved } : x)))}>{c.resolved ? 'Reopen' : 'Resolve'}</Button>}
      </div>
    </li>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <div className="flex min-w-0 shrink-0 flex-col justify-center bg-secondary lg:flex-1 lg:shrink lg:overflow-auto">
        {playable ? <video ref={video} src={asset.url} poster={asset.poster} controls playsInline preload="metadata" onError={onError}
          onLoadedMetadata={(e) => { setDur(e.currentTarget.duration); if (start !== undefined) e.currentTarget.currentTime = start }}
          className={asset.kind === 'audio' ? 'h-16 w-full px-4' : 'max-h-full w-full bg-foreground'} /> : media}
      </div>
      <aside aria-label="Comments" className="w-full shrink-0 border-l lg:w-96 lg:overflow-y-auto">
      {canSee && (
        <div className="flex flex-col gap-2 p-3 text-sm">
          <div className="relative mx-2 my-2 h-1 bg-border">
            {roots.filter((c) => c.rev === rev && c.t !== null && dur).map((c) => (
              <button key={c.id} type="button" onClick={() => { if (!match(c)) setFilter('all'); jump(c) }} aria-label={`${tc(c.t!)} ${c.by}: ${c.text}`} aria-pressed={sel === c.id}
                style={{ left: `${Math.min(100, (c.t! / dur) * 100)}%` }}
                className={`group absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary focus-visible:ring-2 focus-visible:ring-ring ${sel === c.id ? 'ring-2 ring-yellow-400' : ''}`}>
                <span aria-hidden="true" className="pointer-events-none absolute bottom-full left-1/2 mb-1 hidden -translate-x-1/2 rounded-[3px] bg-yellow-100 px-1 text-xs font-semibold text-yellow-900 group-hover:block group-focus-visible:block">{tc(c.t!)}</span>
              </button>
            ))}
          </div>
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
    </div>
  )
}
