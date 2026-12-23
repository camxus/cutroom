'use client'
import * as React from 'react'
import { CheckCircle2, ChevronDown, ChevronUp, RotateCcw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { clearUploads, useUploads } from '@/lib/upload-queue'

/** A small panel in the corner, only as tall as its files. */
export function UploadSidebar() {
  const items = useUploads()
  const [minimized, setMinimized] = React.useState(false)
  const done = items.filter((u) => u.status === 'done').length
  const failed = items.filter((u) => u.status === 'failed').length
  const finished = !!items.length && done === items.length
  const active = items.length - done - failed
  React.useEffect(() => {
    if (!finished) return
    const timer = setTimeout(clearUploads, 4000)
    return () => clearTimeout(timer)
  }, [finished])
  // Leaving the page would cut the uploads off.
  React.useEffect(() => {
    if (!active) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [active])
  if (!items.length) return null
  return (
    <aside aria-label="Uploads" className="glass fixed right-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] z-60 flex max-h-[50dvh] w-80 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-md border shadow-lg">
      <div className="flex items-center gap-1 p-3">
        <div className="mr-auto min-w-0" role="status">
          <h2 className="text-sm font-semibold">{finished ? 'Upload complete' : failed && !active ? 'Some uploads failed' : 'Uploading files…'}</h2>
          <p className="text-xs text-muted-foreground">{done} of {items.length} done{failed ? `, ${failed} failed` : ''}</p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label={minimized ? 'Expand uploads' : 'Minimize uploads'} aria-expanded={!minimized} onClick={() => setMinimized(!minimized)}>{minimized ? <ChevronUp /> : <ChevronDown />}</Button>
        <Button variant="ghost" size="icon-sm" aria-label="Clear finished uploads" disabled={!done && !failed} onClick={clearUploads}><X /></Button>
      </div>
      {!minimized && (
        <ul className="min-h-0 overflow-y-auto border-t">
          {items.map((u) => (
            <li key={u.id} className="flex flex-col gap-1 border-b p-3 text-sm last:border-0">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate">{u.name}</span>
                {u.status === 'done' ? <CheckCircle2 className="size-4 text-success" aria-label="Done" />
                  : u.status === 'failed' ? <Button variant="ghost" size="icon-sm" aria-label={`Retry ${u.name}`} onClick={u.retry}><RotateCcw /></Button>
                  : <span className="text-xs text-muted-foreground">{u.status === 'waiting' ? 'Waiting' : u.percent >= 99 ? 'Verifying' : `${u.percent}%`}</span>}
              </div>
              <div role="progressbar" aria-label={u.name} aria-valuenow={u.percent} aria-valuemin={0} aria-valuemax={100} className="h-1 bg-border">
                <div className={`h-full transition-all ${u.status === 'failed' ? 'w-full bg-destructive' : u.status === 'done' ? 'bg-success' : 'bg-primary'}`} style={u.status === 'failed' ? undefined : { width: `${u.percent}%` }} />
              </div>
              {u.status === 'failed' && <span className="text-xs text-destructive">{u.error ?? 'Upload failed.'} Retry, or close to discard it.</span>}
            </li>
          ))}
        </ul>
      )}
    </aside>
  )
}
