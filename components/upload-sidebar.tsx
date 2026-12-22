'use client'
import * as React from 'react'
import { CheckCircle2, RotateCcw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { clearUploads, useUploads } from '@/lib/upload-queue'

export function UploadSidebar() {
  const items = useUploads()
  const done = items.filter((u) => u.status === 'done').length
  const failed = items.filter((u) => u.status === 'failed').length
  const finished = !!items.length && done === items.length
  React.useEffect(() => {
    if (!finished) return
    const timer = setTimeout(clearUploads, 4000)
    return () => clearTimeout(timer)
  }, [finished])
  if (!items.length) return null
  return (
    <aside aria-label="Uploads" className="glass fixed top-12 right-0 bottom-0 z-60 flex w-80 max-w-full flex-col border-l shadow-lg">
      <div className="flex items-center gap-2 border-b p-3">
        <div className="mr-auto" role="status">
          <h2 className="text-sm font-semibold">{finished ? 'Upload complete' : failed && done + failed === items.length ? 'Some uploads failed' : 'Uploading files…'}</h2>
          <p className="text-xs text-muted-foreground">{done} of {items.length} done{failed ? `, ${failed} failed` : ''}</p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Clear finished uploads" disabled={!done && !failed} onClick={clearUploads}><X /></Button>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {items.map((u) => (
          <li key={u.id} className="flex flex-col gap-1 border-b p-3 text-sm">
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate">{u.name}</span>
              {u.status === 'done' ? <CheckCircle2 className="size-4 text-success" aria-label="Done" />
                : u.status === 'failed' ? <Button variant="ghost" size="icon-sm" aria-label={`Retry ${u.name}`} onClick={u.retry}><RotateCcw /></Button>
                : <span className="text-xs text-muted-foreground">{u.status === 'waiting' ? 'Waiting' : `${u.percent}%`}</span>}
            </div>
            <div role="progressbar" aria-label={u.name} aria-valuenow={u.percent} aria-valuemin={0} aria-valuemax={100} className="h-1 bg-border">
              <div className={`h-full transition-all ${u.status === 'failed' ? 'w-full bg-destructive' : u.status === 'done' ? 'bg-success' : 'bg-primary'}`} style={u.status === 'failed' ? undefined : { width: `${u.percent}%` }} />
            </div>
            {u.status === 'failed' && <span className="text-xs text-destructive">Upload failed. This file will not open after quitting.</span>}
          </li>
        ))}
      </ul>
    </aside>
  )
}
