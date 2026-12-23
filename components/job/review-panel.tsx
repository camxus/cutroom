'use client'
import { AppDialog } from '@/components/app-dialog'

import * as React from 'react'
import { AlertTriangle, Check, Hourglass, MessageSquareWarning, PlusCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useJobActions } from '@/hooks/api/use-jobs'
import type { Access } from '@/lib/types'
import { atRevisionLimit, effectiveLimit } from '@/lib/job-utils'
import type { Job, Workspace } from '@/lib/types'
import { toast } from 'sonner'

function NoteDialog({
  open,
  onOpenChange,
  title,
  description,
  label,
  submitLabel,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  description: string
  label: string
  submitLabel: string
  onSubmit: (note: string) => void
}) {
  const [note, setNote] = React.useState('')
  const [touched, setTouched] = React.useState(false)
  React.useEffect(() => {
    if (open) {
      setNote('')
      setTouched(false)
    }
  }, [open])
  const invalid = note.trim().length < 3
  return (
    <AppDialog open={open} onOpenChange={onOpenChange} className="sm:max-w-lg">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            setTouched(true)
            if (invalid) return
            onSubmit(note.trim())
            onOpenChange(false)
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="review-note">
              {label} <span className="text-destructive">*</span>
            </Label>
            <textarea
              id="review-note"
              rows={5}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              required
              aria-invalid={touched && invalid}
              aria-describedby={touched && invalid ? 'review-note-error' : undefined}
              className="w-full rounded-[3px] border-2 border-input bg-background px-2 py-1.5 text-sm leading-relaxed focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none aria-invalid:border-destructive"
              placeholder="e.g. 0:12 — swap the logo sting for the 2026 version"
            />
            {touched && invalid && (
              <p id="review-note-error" role="alert" className="text-xs text-destructive">A note is required so the editor knows what to change.</p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit">{submitLabel}</Button>
          </DialogFooter>
        </form>
      </AppDialog>
  )
}

export function ReviewPanel({ job, ws, access }: { job: Job; ws: Workspace; access: Access }) {
  const { approve, requestChanges, requestExtraRevision, resolveExtraRevision } = useJobActions()
  const [dialog, setDialog] = React.useState<'changes' | 'extra' | null>(null)
  const limit = effectiveLimit(job, ws)
  const atLimit = atRevisionLimit(job, ws)
  const pendingExtra = job.extraRequest?.status === 'pending'
  const isClient = access === 'contribute'
  const isManager = access === 'manage'

  const extraBanner = isManager && pendingExtra && job.extraRequest && (
    <div role="status" className="flex flex-wrap items-start gap-3 rounded-[3px] border-2 border-warning/50 bg-warning-subtle p-3">
      <PlusCircle className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-sm font-semibold">{job.extraRequest.by} asked for an extra revision</p>
        <p className="text-sm leading-relaxed text-pretty">&ldquo;{job.extraRequest.note}&rdquo;</p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={() => { resolveExtraRevision(job.id, false).then((ok) => ok !== undefined && toast.message('Extra revision declined')) }}>Decline</Button>
        <Button size="sm" onClick={() => { resolveExtraRevision(job.id, true).then((ok) => ok !== undefined && toast.success('Granted 1 extra revision')) }}>Grant 1 revision</Button>
      </div>
    </div>
  )

  if (job.status !== 'for_review' || !isClient) {
    return extraBanner || null
  }

  return (
    <>
      <section aria-labelledby="review-heading" className="flex flex-col gap-3 rounded-[3px] border-2 border-primary bg-info-subtle p-4">
        <div className="flex flex-col gap-1">
          <h2 id="review-heading" className="text-base font-semibold">Rev {job.revision} is ready for your review</h2>
          <p className="text-sm text-muted-foreground">
            Review the deliverables below, then approve or request changes.{' '}
            <span className="font-mono">
              {limit === null ? 'Unlimited revisions on this job.' : `${job.revision} of ${limit} revisions used.`}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => { approve(job.id).then((ok) => ok !== undefined && toast.success(`Approved Rev ${job.revision}`)) }}>
            <Check aria-hidden="true" />
            Approve
          </Button>
          <Button
            variant="outline"
            onClick={() => setDialog('changes')}
            disabled={atLimit}
            aria-describedby={atLimit ? 'limit-reason' : undefined}
          >
            <MessageSquareWarning aria-hidden="true" />
            Request changes
          </Button>
        </div>
        {atLimit && (
          <div id="limit-reason" className="flex flex-wrap items-start gap-3 rounded-[3px] border bg-card p-3">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
              <p className="font-medium">Revision limit reached</p>
              <p className="leading-relaxed text-muted-foreground">
                This job includes {limit} revision{limit === 1 ? '' : 's'} and Rev {job.revision} is the last one, so changes
                can&apos;t be requested. You can approve it, or ask the studio to grant an extra revision.
              </p>
            </div>
            {pendingExtra ? (
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-warning">
                <Hourglass className="size-4" aria-hidden="true" />
                Extra revision requested
              </span>
            ) : (
              <Button variant="outline" size="sm" onClick={() => setDialog('extra')}>
                Ask for extra revision
              </Button>
            )}
          </div>
        )}
        {job.extraRequest?.status === 'declined' && atLimit && (
          <p className="text-xs text-muted-foreground">Your last extra revision request was declined.</p>
        )}
      </section>

      <NoteDialog
        open={dialog === 'changes'}
        onOpenChange={(o) => !o && setDialog(null)}
        title={`Request changes on Rev ${job.revision}`}
        description={`The editor will work on Rev ${job.revision + 1}.${limit !== null ? ` That uses ${job.revision + 1} of ${limit} revisions.` : ''}`}
        label="What needs to change?"
        submitLabel="Request changes"
        onSubmit={(note) => { requestChanges(job.id, note).then((ok) => ok !== undefined && toast.success('Changes requested')) }}
      />
      <NoteDialog
        open={dialog === 'extra'}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Ask for an extra revision"
        description="The studio manager will grant or decline it. Once granted you can request changes again."
        label="Why do you need another revision?"
        submitLabel="Send request"
        onSubmit={(note) => { requestExtraRevision(job.id, note).then((ok) => ok !== undefined && toast.success('Extra revision requested')) }}
      />
    </>
  )
}
