'use client'
import * as React from 'react'
import { CheckCircle2, ChevronDown, ChevronUp, RotateCcw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { clearTransfers, useUploads, type Kind, type Upload } from '@/lib/upload-queue'

const TEXT = {
  upload: { region: 'Uploads', done: 'Upload complete', failed: 'Some uploads failed', active: 'Uploading files…', last: 'Verifying', error: 'Upload failed.', close: 'discard' },
  download: { region: 'Downloads', done: 'Download complete', failed: 'Some downloads failed', active: 'Downloading files…', last: 'Saving', error: 'Download failed.', close: 'dismiss' },
}

/** Upload and download progress, stacked in the corner. */
export function UploadSidebar() {
  const all = useUploads()
  if (!all.length) return null
  return (
    // data-transfers: clicks here must not close a dialog that is open behind.
    <div data-transfers className="pointer-events-auto fixed right-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] z-60 flex w-80 max-w-[calc(100vw-1.5rem)] flex-col gap-2">
      {(['upload', 'download'] as const).map((kind) => <Panel key={kind} kind={kind} items={all.filter((u) => u.kind === kind)} />)}
    </div>
  )
}

/** A small panel, only as tall as its files. */
function Panel({ kind, items }: { kind: Kind; items: Upload[] }) {
  const text = TEXT[kind]
  const [minimized, setMinimized] = React.useState(false)
  const done = items.filter((u) => u.status === 'done').length
  const failed = items.filter((u) => u.status === 'failed').length
  const finished = !!items.length && done === items.length
  const active = items.length - done - failed
  React.useEffect(() => {
    if (!finished) return
    const timer = setTimeout(() => clearTransfers(kind), 4000)
    return () => clearTimeout(timer)
  }, [finished, kind])
  // Leaving the page would cut the transfers off.
  React.useEffect(() => {
    if (!active) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [active])
  if (!items.length) return null
  return (
    <aside aria-label={text.region} className="glass flex max-h-[40dvh] flex-col overflow-hidden rounded-md border shadow-lg">
      <div className="flex items-center gap-1 p-3">
        <div className="mr-auto min-w-0" role="status">
          <h2 className="text-sm font-semibold">{finished ? text.done : failed && !active ? text.failed : text.active}</h2>
          <p className="text-xs text-muted-foreground">{done} of {items.length} done{failed ? `, ${failed} failed` : ''}</p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label={`${minimized ? 'Expand' : 'Minimize'} ${text.region.toLowerCase()}`} aria-expanded={!minimized} onClick={() => setMinimized(!minimized)}>{minimized ? <ChevronUp /> : <ChevronDown />}</Button>
        <Button variant="ghost" size="icon-sm" aria-label={`Clear finished ${text.region.toLowerCase()}`} disabled={!done && !failed} onClick={() => clearTransfers(kind)}><X /></Button>
      </div>
      {!minimized && (
        <ul className="min-h-0 overflow-y-auto border-t">
          {items.map((u) => (
            <li key={u.id} className="flex flex-col gap-1 border-b p-3 text-sm last:border-0">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate">{u.name}</span>
                {u.status === 'done' ? <CheckCircle2 className="size-4 text-success" aria-label="Done" />
                  : u.status === 'failed' ? <Button variant="ghost" size="icon-sm" aria-label={`Retry ${u.name}`} onClick={u.retry}><RotateCcw /></Button>
                  : <span className="text-xs text-muted-foreground">{u.status === 'waiting' ? 'Waiting' : u.percent >= 99 ? text.last : `${u.percent}%`}</span>}
              </div>
              <div role="progressbar" aria-label={u.name} aria-valuenow={u.percent} aria-valuemin={0} aria-valuemax={100} className="h-1 bg-border">
                <div className={`h-full transition-all ${u.status === 'failed' ? 'w-full bg-destructive' : u.status === 'done' ? 'bg-success' : 'bg-primary'}`} style={u.status === 'failed' ? undefined : { width: `${u.percent}%` }} />
              </div>
              {u.status === 'failed' && <span className="text-xs text-destructive">{u.error ?? text.error} Retry, or close to {text.close} it.</span>}
            </li>
          ))}
        </ul>
      )}
    </aside>
  )
}
