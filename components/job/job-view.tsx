'use client'
import { Input } from '@/components/ui/input'

import { EditableText } from '@/components/editable-text'
import { EditableTitle } from '@/components/editable-title'
import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Calendar, Copy, SearchX, Trash2, User } from 'lucide-react'
import { AppShell } from '@/components/shell/app-shell'
import { AccessGate, EmptyState } from '@/components/shell/access-gate'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { JobEstimate, PriorityMenu, RequestActions } from '@/components/job/job-controls'
import { ExemptionBadge, StatusLozenge } from '@/components/status-lozenge'
import { DuplicateDialog } from '@/components/workspace/duplicate-dialog'
import { DeleteJobsDialog } from '@/components/workspace/delete-jobs-dialog'
import { generalId } from '@/hooks/api/use-projects'
import { useWorkspaces } from '@/hooks/api/use-workspaces'
import { useJobActions, useJobs } from '@/hooks/api/use-jobs'
import { STATUS_LABEL, STATUS_ORDER, formatDate } from '@/lib/job-utils'
import type { JobStatus } from '@/lib/types'
import { ReviewPanel } from './review-panel'
import { RevisionLimitControl } from './revision-limit-control'
import { JobBucket } from './job-bucket'
import { RevisionHistory } from './revision-history'
import { ActivityFeed } from './activity-feed'
import { toast } from 'sonner'

export function JobView({ wsId, jobId }: { wsId: string; jobId: string }) {
  const { workspaces } = useWorkspaces()
  const { jobs } = useJobs()
  const { setStatus, updateJob } = useJobActions()
  const ws = workspaces.find((w) => w.id === wsId)
  const job = jobs.find((j) => j.id === jobId && j.workspaceId === wsId)
  const [dup, setDup] = React.useState(false)
  const [removing, setRemoving] = React.useState(false)
  const router = useRouter()

  return (
    <AppShell
      crumbs={[
        { label: 'Workspaces', href: '/' },
        { label: ws?.client ?? 'Workspace', href: ws ? `/w?ws=${ws.id}` : '/' },
        { label: job?.key ?? 'Job' },
      ]}
    >
      <AccessGate ws={ws} projectId={ws && job ? (job.projectId ?? generalId(ws.id)) : undefined}>
        {(access) => {
          if (!ws) return null
          if (!job || (access !== 'manage' && job.requestDecision === 'declined')) {
            return (
              <EmptyState
                icon={SearchX}
                title="Job not found"
                description="This job doesn't exist, was declined, or you don't have access to it."
                action={<Button variant="outline" render={<Link href={`/w?ws=${ws.id}`} />} nativeButton={false}>Back to {ws.client}</Button>}
              />
            )
          }
          const isManager = access === 'manage'
          return (
            <div className="mx-auto flex max-w-6xl flex-col gap-5 p-4 md:p-6">
              <div className="flex flex-col gap-3">
                <Link
                  href={access === 'view' ? `/project?ws=${ws.id}&id=${job.projectId ?? generalId(ws.id)}` : `/w?ws=${ws.id}`}
                  className="inline-flex w-fit items-center gap-1 rounded-[3px] text-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  {access === 'view' ? 'Back to project' : 'All jobs'}
                </Link>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-2">
                    <p className="font-mono text-xs text-muted-foreground">{job.key}</p>
                    <h1 className="text-2xl font-semibold tracking-tight text-balance">
                      <EditableTitle value={job.title} canEdit={access !== 'view'} onSave={(title) => updateJob(job.id, { title }, 'renamed the job')} label="Job title" placeholder="Add a job title" emptyText="Untitled job" className="text-2xl font-semibold tracking-tight" />
                    </h1>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusLozenge job={job} ws={ws} />
                      <RequestActions job={job} />
                      <ExemptionBadge job={job} />
                      <PriorityMenu job={job} />
                      <JobEstimate job={job} />
                    </div>
                  </div>
                  {isManager && (
                    <div className="flex items-center gap-2">
                      <Select
                        value={job.status}
                        onValueChange={(v) => {
                          if (!v) return
                          setStatus([job.id], v as JobStatus)
                          toast.success(`Status set to ${STATUS_LABEL[v as JobStatus]}`)
                        }}
                        items={STATUS_LABEL}
                      >
                        <SelectTrigger className="h-8 w-48" aria-label="Job status">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STATUS_ORDER.map((s) => (
                            <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button variant="outline" onClick={() => setDup(true)}>
                        <Copy aria-hidden="true" />
                        Duplicate
                      </Button>
                      <Button variant="outline" onClick={() => setRemoving(true)}>
                        <Trash2 aria-hidden="true" />
                        Delete
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
                <div className="flex min-w-0 flex-col gap-5">
                  <ReviewPanel job={job} ws={ws} access={access} />
                  <section aria-labelledby="desc-heading" className="flex flex-col gap-2">
                    <h2 id="desc-heading" className="text-sm font-semibold">Description</h2>
                    <EditableText jobId={job.id} value={job.description} canEdit={access !== 'view'} onSave={(description) => updateJob(job.id, { description }, 'edited the description')} />
                  </section>
                  <JobBucket job={job} ws={ws} access={access} />
                  <RevisionHistory job={job} />
                </div>

                <aside className="flex flex-col gap-4">
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-[3px] border bg-card p-4 text-sm">
                    <dt className="text-muted-foreground">Revision</dt>
                    <dd className="font-mono">{job.revision}</dd>
                    <dt className="text-muted-foreground">Delivered by</dt>
                    <dd className="flex items-center gap-1.5"><Calendar className="size-3.5 text-muted-foreground" aria-hidden="true" />{isManager ? (
                      <Input type="date" aria-label="Delivered by" className="h-8 w-40" key={job.dueDate} defaultValue={job.dueDate.slice(0, 10)} onBlur={(e) => { if (e.target.value !== job.dueDate.slice(0, 10)) updateJob(job.id, { dueDate: e.target.value }, 'changed the delivery date') }} />
                    ) : job.dueDate ? formatDate(job.dueDate) : 'Not set'}</dd>
                    <dt className="text-muted-foreground">Assignee</dt>
                    <dd className="flex items-center gap-1.5"><User className="size-3.5 text-muted-foreground" aria-hidden="true" />{job.assignee ?? 'Unassigned'}</dd>
                    <dt className="text-muted-foreground">Created by</dt>
                    <dd>{job.createdBy}</dd>
                    <dt className="text-muted-foreground">Created</dt>
                    <dd>{formatDate(job.createdAt)}</dd>
                  </dl>
                  {isManager && <RevisionLimitControl job={job} ws={ws} />}
                  <ActivityFeed job={job} />
                </aside>
              </div>
              <DuplicateDialog jobIds={dup ? [job.id] : null} onClose={() => setDup(false)} />
              <DeleteJobsDialog jobs={removing ? [job] : null} onClose={() => setRemoving(false)} onDone={() => router.replace(`/w?ws=${ws.id}&tab=jobs`)} />
            </div>
          )
        }}
      </AccessGate>
    </AppShell>
  )
}
