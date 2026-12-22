'use client'
import { AppDialog } from '@/components/app-dialog'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Film } from 'lucide-react'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { useStore } from '@/lib/store'
import { formatBytes, titleFromFilename } from '@/lib/job-utils'
import { fileToAsset } from '@/lib/uploads'
import type { Workspace } from '@/lib/types'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'

type Mode = 'per_file' | 'single'

export function BulkDropDialog({ ws, files, onClose }: { ws: Workspace; files: File[] | null; onClose: () => void }) {
  const { role, actorName, createJobs, addAssets, linkAssets } = useStore()
  const router = useRouter()
  const [mode, setMode] = React.useState<Mode>('per_file')
  const [titles, setTitles] = React.useState<string[]>([])
  const [singleTitle, setSingleTitle] = React.useState('')
  const [progress, setProgress] = React.useState<number[] | null>(null)

  React.useEffect(() => {
    if (!files) return
    setMode('per_file')
    setTitles(files.map((f) => titleFromFilename(f.name)))
    setSingleTitle(`${files.length} videos — ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`)
    setProgress(null)
  }, [files])

  const count = files?.length ?? 0
  const noun = role === 'manager' ? 'job' : 'job request'
  const uploading = progress !== null
  const done = progress?.every((p) => p >= 100) ?? false

  function start() {
    if (!files) return
    const sizes = files.map((f) => Math.max(1, f.size))
    const current = files.map(() => 0)
    setProgress([...current])
    const timer = setInterval(() => {
      for (let i = 0; i < current.length; i++) {
        if (current[i] < 100) current[i] = Math.min(100, current[i] + Math.max(4, 40 - Math.log10(sizes[i]) * 4) * Math.random())
      }
      setProgress([...current])
      if (current.every((p) => p >= 100)) {
        clearInterval(timer)
        finish()
      }
    }, 180)
  }

  function finish() {
    if (!files) return
    const drafts =
      mode === 'per_file'
        ? files.map((_, i) => ({ title: titles[i] || 'Untitled job', description: '', dueDate: '', priority: 'medium' as const, assetIds: [] }))
        : [{ title: singleTitle || 'Untitled job', description: `${files.length} source videos`, dueDate: '', priority: 'medium' as const, assetIds: [] }]
    const created = createJobs(ws.id, drafts)
    const all = created.flatMap((job, i) => {
      const group = mode === 'per_file' ? [files[i]] : files
      const list = group.map((f) => fileToAsset(f, { workspaceId: ws.id, scope: 'job', jobId: job.id, uploadedBy: actorName }))
      return list.map((a) => ({ jobId: job.id, asset: a }))
    })
    addAssets(all.map((x) => x.asset))
    created.forEach((job) => linkAssets(job.id, all.filter((x) => x.jobId === job.id).map((x) => x.asset.id)))
    toast.success(`Created ${created.length} ${noun}${created.length === 1 ? '' : 's'}`)
    setTimeout(() => {
      onClose()
      if (created.length === 1) router.push(`/job?ws=${ws.id}&job=${created[0].id}`)
    }, 500)
  }

  const createCount = mode === 'per_file' ? count : 1

  return (
    <AppDialog open={files !== null} onOpenChange={(o) => !o && !uploading && onClose()} className="flex max-h-[90dvh] flex-col sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            Create {count} {noun}
            {count === 1 ? '' : 's'}?
          </DialogTitle>
          <DialogDescription>
            You dropped {count} video file{count === 1 ? '' : 's'} on {ws.client}.
            {role !== 'manager' && ' The manager will accept or decline each request.'}
          </DialogDescription>
        </DialogHeader>

        <fieldset disabled={uploading} className="flex flex-col gap-2">
          <legend className="sr-only">How should these files become jobs?</legend>
          {(
            [
              ['per_file', `One ${noun} per file`, `${count} ${noun}s, titles taken from filenames`],
              ['single', `One ${noun} with all files`, `All ${count} files attached to a single ${noun}`],
            ] as const
          ).map(([value, label, hint]) => (
            <label
              key={value}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-[3px] border-2 p-3 has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2',
                mode === value ? 'border-primary bg-info-subtle' : 'border-border'
              )}
            >
              <input
                type="radio"
                name="bulk-mode"
                value={value}
                checked={mode === value}
                onChange={() => setMode(value)}
                className="mt-0.5 size-4 accent-primary"
              />
              <span className="flex flex-col">
                <span className="text-sm font-medium">{label}</span>
                <span className="text-xs text-muted-foreground">{hint}</span>
              </span>
            </label>
          ))}
        </fieldset>

        {mode === 'single' && !uploading && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="single-title">Job title</Label>
            <Input id="single-title" value={singleTitle} onChange={(e) => setSingleTitle(e.target.value)} />
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto rounded-[3px] border">
          <ul className="divide-y">
            {files?.map((f, i) => {
              const p = progress?.[i] ?? 0
              return (
                <li key={`${f.name}-${i}`} className="flex flex-col gap-1.5 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <Film className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    {mode === 'per_file' && !uploading ? (
                      <Input
                        value={titles[i] ?? ''}
                        onChange={(e) => setTitles((t) => t.map((x, j) => (j === i ? e.target.value : x)))}
                        aria-label={`Job title for ${f.name}`}
                        className="h-7 flex-1"
                      />
                    ) : (
                      <span className="min-w-0 flex-1 truncate text-sm">{f.name}</span>
                    )}
                    <span className="shrink-0 font-mono text-xs text-muted-foreground">{formatBytes(f.size)}</span>
                    {uploading && p >= 100 && <CheckCircle2 className="size-4 shrink-0 text-success" aria-label="Uploaded" />}
                  </div>
                  {mode === 'per_file' && !uploading && (
                    <p className="truncate pl-6 font-mono text-[11px] text-muted-foreground">{f.name}</p>
                  )}
                  {uploading && (
                    <Progress value={Math.round(p)} aria-label={`Uploading ${f.name}`} className="h-1.5" />
                  )}
                </li>
              )
            })}
          </ul>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={uploading}>Cancel</Button>
          <Button onClick={start} disabled={uploading || (mode === 'per_file' && titles.some((t) => !t.trim()))}>
            {done ? 'Done' : uploading ? 'Uploading…' : `Create ${createCount} ${noun}${createCount === 1 ? '' : 's'}`}
          </Button>
        </DialogFooter>
      </AppDialog>
  )
}
