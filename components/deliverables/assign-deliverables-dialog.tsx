'use client'
import * as React from 'react'
import { X } from 'lucide-react'
import { AppDialog } from '@/components/app-dialog'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { defaultRevision, revisionItems, useSubmitDeliverables } from '@/components/job/deliverable-upload-dialog'
import { generalId, useProjects } from '@/hooks/api/use-projects'
import { useJobs } from '@/hooks/api/use-jobs'
import { effectiveLimit, formatBytes } from '@/lib/job-utils'
import type { Workspace } from '@/lib/types'

/** Where should files dropped on the deliverables page go? Open while `files` has entries. */
export function AssignDeliverablesDialog({ ws, files, initialProject, initialJob, onRemove, onClose }: {
  ws: Workspace
  files: File[]
  initialProject?: string
  initialJob?: string
  onRemove: (index: number) => void
  onClose: () => void
}) {
  const { jobs } = useJobs(ws.id)
  const { projects } = useProjects(ws.id)
  const submit = useSubmitDeliverables(ws)
  const [project, setProject] = React.useState('all')
  const [jobId, setJobId] = React.useState('')
  const [target, setTarget] = React.useState('new')
  const [note, setNote] = React.useState('')
  const open = files.length > 0
  const projectOf = (j: (typeof jobs)[number]) => j.projectId ?? generalId(ws.id)
  // Requests that were not accepted yet cannot take deliverables.
  const eligible = jobs.filter((j) => j.status !== 'requested' && j.requestDecision !== 'declined')
  const shown = eligible.filter((j) => project === 'all' || projectOf(j) === project)
  const job = shown.find((j) => j.id === jobId)
  const limit = job ? effectiveLimit(job, ws) : null

  function choose(id: string) {
    const next = eligible.find((j) => j.id === id)
    setJobId(next?.id ?? '')
    setTarget(next ? defaultRevision(next) : 'new')
  }

  React.useEffect(() => {
    if (!open) return
    setProject(initialProject ?? 'all')
    setNote('')
    choose(initialJob ?? '')
    // Only when the dialog opens, so a refetch does not undo the choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const projectItems: Record<string, string> = { all: 'All projects', ...Object.fromEntries(projects.map((p) => [p.id, p.name])) }
  const jobItems = Object.fromEntries(shown.map((j) => [j.id, `${j.key} · ${j.title}`]))
  const targets = job ? revisionItems(job) : {}

  const picker = (id: string, label: string, value: string | null, items: Record<string, string>, onChange: (v: string) => void, placeholder?: string) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} items={items} onValueChange={(v) => v && onChange(String(v))}>
        <SelectTrigger id={id} className="h-8 w-full"><SelectValue placeholder={placeholder} /></SelectTrigger>
        <SelectContent>{Object.entries(items).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  )

  return (
    <AppDialog open={open} onOpenChange={(o) => !o && onClose()} className="sm:max-w-lg">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!job) return
          onClose()
          void submit(job, files, target, note)
        }}
      >
        <DialogHeader>
          <DialogTitle>Assign {files.length} deliverable{files.length === 1 ? '' : 's'}</DialogTitle>
          <DialogDescription>Choose the job these files belong to. A new revision moves the job to For Review.</DialogDescription>
        </DialogHeader>

        <ul className="max-h-40 divide-y overflow-y-auto rounded-[3px] border">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-2 px-3 py-1.5 text-sm">
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <span className="font-mono text-xs text-muted-foreground">{formatBytes(f.size)}</span>
              <Button type="button" variant="ghost" size="icon-xs" aria-label={`Remove ${f.name}`} onClick={() => onRemove(i)}><X /></Button>
            </li>
          ))}
        </ul>

        {picker('assign-project', 'Filter by project', project, projectItems, (v) => {
          setProject(v)
          if (v !== 'all' && job && projectOf(job) !== v) choose('')
        })}
        {picker('assign-job', 'Job', job?.id ?? null, jobItems, choose, shown.length ? 'Choose a job' : 'No jobs in this project')}
        {job && picker('assign-rev', 'Revision', target, targets, setTarget)}
        {job && target === 'new' && limit !== null && job.revision + 1 > limit && (
          <p className="-mt-2 text-xs text-warning">Rev {job.revision + 1} exceeds this job&apos;s limit of {limit}.</p>
        )}
        {job && target === 'new' && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="assign-note">Note to client (optional)</Label>
            <Textarea id="assign-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What changed in this revision" />
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!job}>{job && target === 'new' ? `Submit Rev ${job.revision + 1}` : 'Upload'}</Button>
        </DialogFooter>
      </form>
    </AppDialog>
  )
}
