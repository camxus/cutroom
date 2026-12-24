'use client'
import { AppDialog } from '@/components/app-dialog'

import * as React from 'react'
import { withinLimit } from '@/lib/upload-limit'
import { Paperclip, X } from 'lucide-react'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useJobActions } from '@/hooks/api/use-jobs'
import { useAssetActions } from '@/hooks/api/use-assets'
import { atRevisionLimit, effectiveLimit, formatBytes } from '@/lib/job-utils'
import type { Job, Workspace } from '@/lib/types'
import { toast } from 'sonner'

export const defaultRevision = (job: Job) => (job.revision === 0 || job.status === 'changes_requested' ? 'new' : String(job.revision))

export const revisionItems = (job: Job): Record<string, string> => ({
  new: `Rev ${job.revision + 1} (new) — submit for review`,
  ...Object.fromEntries(Array.from({ length: job.revision }, (_, i) => [String(i + 1), `Rev ${i + 1} (add to existing)`])),
})

/** Uploads deliverables to a job. `target` is 'new' or an existing revision number. */
export function useSubmitDeliverables(ws: Workspace) {
  const { submitRevision } = useJobActions()
  const { addAssets } = useAssetActions()
  return async (job: Job, files: File[], target: string, note: string) => {
    const rev = target === 'new' ? job.revision + 1 : Number(target)
    // Files are stored before the client is asked to review them.
    const ids = await addAssets(files.map((file) => ({ file, workspaceId: ws.id, scope: 'deliverable' as const, jobId: job.id, revision: rev })))
    if (!ids) return
    if (target !== 'new') return void toast.success(`Added ${files.length} file${files.length === 1 ? '' : 's'} to Rev ${rev}`)
    if ((await submitRevision(job.id, ids as string[], note.trim() || undefined)) !== undefined) toast.success(`Rev ${rev} submitted for review`)
  }
}

export function DeliverableUploadDialog({
  job,
  ws,
  open,
  onOpenChange,
}: {
  job: Job
  ws: Workspace
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const submit = useSubmitDeliverables(ws)
  const [files, setFiles] = React.useState<File[]>([])
  const [target, setTarget] = React.useState('new')
  const [note, setNote] = React.useState('')
  const inputRef = React.useRef<HTMLInputElement>(null)
  const next = job.revision + 1
  const limit = effectiveLimit(job, ws)
  const overLimit = limit !== null && job.revision >= limit && job.status !== 'changes_requested'
  const exceeds = limit !== null && next > limit

  React.useEffect(() => {
    if (open) {
      setFiles([])
      setNote('')
      setTarget(defaultRevision(job))
    }
  }, [open, job.revision, job.status])

  const items = revisionItems(job)

  return (
    <AppDialog open={open} onOpenChange={onOpenChange} className="sm:max-w-lg">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!files.length) return
            onOpenChange(false)
            void submit(job, files, target, note)
          }}
        >
          <DialogHeader>
            <DialogTitle>Upload deliverables</DialogTitle>
            <DialogDescription>Tag files with a revision. A new revision moves the job to For Review.</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="deliv-rev">Revision</Label>
            <Select value={target} onValueChange={(v) => v && setTarget(String(v))} items={items}>
              <SelectTrigger id="deliv-rev" className="h-8 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(items).map(([v, l]) => (
                  <SelectItem key={v} value={v}>{l}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {target === 'new' && exceeds && (
              <p className="text-xs text-warning">
                Rev {next} exceeds this job&apos;s limit of {limit}.{overLimit ? ' Consider setting an exemption first.' : ''}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Button type="button" variant="outline" className="self-start" onClick={() => inputRef.current?.click()}>
              <Paperclip aria-hidden="true" />
              Choose files
            </Button>
            <input
              ref={inputRef}
              type="file"
              multiple
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(e) => {
                const picked = withinLimit(Array.from(e.target.files ?? []))
                setFiles((f) => [...f, ...picked])
                e.target.value = ''
              }}
            />
            {files.length > 0 ? (
              <ul className="max-h-48 divide-y overflow-y-auto rounded-[3px] border">
                {files.map((f, i) => (
                  <li key={`${f.name}-${i}`} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                    <span className="min-w-0 flex-1 truncate">{f.name}</span>
                    <span className="font-mono text-xs text-muted-foreground">{formatBytes(f.size)}</span>
                    <Button type="button" variant="ghost" size="icon-xs" aria-label={`Remove ${f.name}`} onClick={() => setFiles((x) => x.filter((_, j) => j !== i))}>
                      <X />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">No files chosen.</p>
            )}
          </div>

          {target === 'new' && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="deliv-note">Note to client (optional)</Label>
              <textarea
                id="deliv-note"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="What changed in this revision"
                className="w-full rounded-[3px] border-2 border-input bg-background px-2 py-1.5 text-sm leading-relaxed focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
              />
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={!files.length}>
              {target === 'new' ? `Submit Rev ${next}` : 'Upload'}
            </Button>
          </DialogFooter>
        </form>
      </AppDialog>
  )
}

export { atRevisionLimit }
