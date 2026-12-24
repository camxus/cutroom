'use client'
import { RecurringList } from '@/components/workspace/recurring-list'

import * as React from 'react'
import Link from 'next/link'
import { Check, ClipboardList, Copy, Inbox, Plus, Search, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EmptyState } from '@/components/shell/access-gate'
import { PriorityMenu } from '@/components/job/job-controls'
import { ExemptionBadge, StatusLozenge } from '@/components/status-lozenge'
import { useJobActions, useJobs } from '@/hooks/api/use-jobs'
import { useRole } from '@/hooks/api/use-access'
import type { Access } from '@/lib/types'
import { STATUS_LABEL, STATUS_ORDER, formatDate } from '@/lib/job-utils'
import type { Job, JobStatus, Workspace } from '@/lib/types'
import { CreateJobsDialog } from './create-jobs-dialog'
import { DuplicateDialog } from './duplicate-dialog'
import { DeleteJobsDialog } from './delete-jobs-dialog'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'

const STATUS_FILTER_ITEMS: Record<string, string> = { all: 'All statuses', ...STATUS_LABEL }

function JobLink({ ws, job }: { ws: Workspace; job: Job }) {
  return (
    <Link
      href={`/job?ws=${ws.id}&job=${job.id}`}
      className="rounded-[3px] font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
    >
      {job.title}
    </Link>
  )
}

function PendingRequests({ ws, jobs }: { ws: Workspace; jobs: Job[] }) {
  const { resolveJobRequest } = useJobActions()
  if (jobs.length === 0) return null
  return (
    <section aria-labelledby="requests-heading" className="flex flex-col gap-2 rounded-[3px] border-2 border-warning/40 bg-warning-subtle p-3">
      <h2 id="requests-heading" className="flex items-center gap-2 text-sm font-semibold">
        <Inbox className="size-4" aria-hidden="true" />
        {jobs.length} job request{jobs.length === 1 ? '' : 's'} from the client
      </h2>
      <ul className="flex flex-col divide-y rounded-[3px] border bg-card">
        {jobs.map((j) => (
          <li key={j.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
            <span className="font-mono text-xs text-muted-foreground">{j.key}</span>
            <span className="min-w-0 flex-1">
              <JobLink ws={ws} job={j} />
              <span className="block text-xs text-muted-foreground">
                Requested by {j.createdBy} · {formatDate(j.createdAt)}
              </span>
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  resolveJobRequest(j.id, false)
                  toast.message(`Declined ${j.key}`)
                }}
              >
                <X aria-hidden="true" />
                Decline
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  resolveJobRequest(j.id, true)
                  toast.success(`Approved ${j.key}`, { description: 'Moved to To Do' })
                }}
              >
                <Check aria-hidden="true" />
                Approve
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function StatusSelect({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: JobStatus | null
  onChange: (s: JobStatus) => void
  label: string
  placeholder?: string
}) {
  return (
    <Select value={value} onValueChange={(v) => v && onChange(v as JobStatus)} items={STATUS_LABEL}>
      <SelectTrigger className="h-8 w-44" aria-label={label}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {STATUS_ORDER.map((s) => (
          <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function JobsBoard({ ws, jobs, canMove }: { ws: Workspace; jobs: Job[]; canMove: boolean }) {
  const { setStatus } = useJobActions()
  const [dragId, setDragId] = React.useState<string>()
  const [over, setOver] = React.useState<JobStatus>()
  const move = (id: string | undefined, to: JobStatus | undefined) => {
    const job = jobs.find((j) => j.id === id)
    setDragId(undefined)
    setOver(undefined)
    if (!canMove || !job || !to || job.status === to) return
    setStatus([job.id], to)
    toast.success(`Moved ${job.key} to ${STATUS_LABEL[to]}`, { action: { label: 'Undo', onClick: () => setStatus([job.id], job.status) } })
  }
  return (
    <div className="-mx-4 overflow-x-auto px-4 md:-mx-6 md:px-6">
      <div className="grid min-w-full grid-flow-col auto-cols-[minmax(240px,1fr)] gap-3">
        {STATUS_ORDER.map((status) => {
          const col = jobs.filter((j) => j.status === status)
          return (
            <section key={status} aria-label={`${STATUS_LABEL[status]}, ${col.length} jobs`} className={`flex min-w-0 flex-col gap-2 rounded-[3px] bg-secondary p-2 ${over === status ? 'ring-2 ring-ring' : ''}`}
              onDragOver={(e) => { if (dragId) { e.preventDefault(); setOver(status) } }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(undefined) }}
              onDrop={(e) => { if (dragId) { e.preventDefault(); move(dragId, status) } }}
            >
              <h3 className="flex items-center justify-between px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {STATUS_LABEL[status]}
                <span className="font-mono">{col.length}</span>
              </h3>
              <ul className="flex flex-col gap-2">
                {col.map((j) => (
                  <li
                    key={j.id}
                    draggable={canMove}
                    onDragStart={(e) => { e.dataTransfer.setData('text/plain', j.id); e.dataTransfer.effectAllowed = 'move'; setDragId(j.id) }}
                    onDragEnd={() => { setDragId(undefined); setOver(undefined) }}
                    onKeyDown={(e) => {
                      if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
                      e.preventDefault()
                      move(j.id, STATUS_ORDER[STATUS_ORDER.indexOf(status) + (e.key === 'ArrowLeft' ? -1 : 1)])
                    }}
                    className={`${canMove ? 'cursor-grab active:cursor-grabbing' : ''} ${dragId === j.id ? 'opacity-50' : ''}`}
                  >
                    <Link
                      draggable={false}
                      href={`/job?ws=${ws.id}&job=${j.id}`}
                      className="flex min-w-0 flex-col gap-2 overflow-hidden rounded-[3px] border bg-card p-2.5 text-sm transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
                    >
                      <span className="font-medium text-pretty [overflow-wrap:anywhere]">{j.title}</span>
                      <span className="flex flex-wrap items-center gap-1.5">
                        <StatusLozenge job={j} ws={ws} />
                        <ExemptionBadge job={j} />
                      </span>
                      <span className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="font-mono">{j.key}</span>
                        <span className="flex items-center gap-2">
                          {j.dueDate && <span>Delivered by {formatDate(j.dueDate)}</span>}
                          <PriorityMenu job={j} iconOnly />
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
                {col.length === 0 && <li className="px-1 py-4 text-center text-xs text-muted-foreground">No jobs</li>}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}

export function JobsPanel({ ws, access }: { ws: Workspace; access: Access }) {
  const { setStatus } = useJobActions()
  const { role } = useRole()
  const all = useJobs(ws.id).jobs
  const [query, setQuery] = React.useState('')
  const [status, setStatusFilter] = React.useState<string>('all')
  const [view, setView] = React.useState<'table' | 'board'>('table')
  const [selected, setSelected] = React.useState<string[]>([])
  const [creating, setCreating] = React.useState(false)
  const [dupIds, setDupIds] = React.useState<string[] | null>(null)
  const [deleteIds, setDeleteIds] = React.useState<string[] | null>(null)
  const isManager = access === 'manage'
  const canRequest = access === 'contribute' || isManager

  const visible = all.filter((j) => j.requestDecision !== 'declined')
  const pending = isManager ? visible.filter((j) => j.status === 'requested' && j.createdByRole !== 'manager' && !j.requestDecision) : []
  const list = visible.filter(
    (j) =>
      (status === 'all' || j.status === status) &&
      `${j.key} ${j.title} ${j.description}`.toLowerCase().includes(query.toLowerCase())
  )
  const allOn = list.length > 0 && list.every((j) => selected.includes(j.id))

  return (
    <div className="flex flex-col gap-4">
      <PendingRequests ws={ws} jobs={pending} />
      {isManager && <RecurringList wsId={ws.id} />}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search jobs"
            aria-label="Search jobs"
            className="w-52 pl-8"
          />
        </div>
        <Select value={status} onValueChange={(v) => setStatusFilter(String(v ?? 'all'))} items={STATUS_FILTER_ITEMS}>
          <SelectTrigger className="h-8 w-44" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUS_ORDER.map((s) => (
              <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div role="group" aria-label="View" className="inline-flex">
          {(['table', 'board'] as const).map((v, i) => (
            <Button
              key={v}
              variant={view === v ? 'default' : 'outline'}
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={cn('capitalize', i === 0 ? 'rounded-r-none' : '-ml-0.5 rounded-l-none')}
            >
              {v}
            </Button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {canRequest && (
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" />
              {isManager ? 'Create job' : 'Request job'}
            </Button>
          )}
        </div>
      </div>

      {canRequest && (
        <p className="text-xs text-muted-foreground">
          Tip: drop video files anywhere on this page to create {isManager ? 'jobs' : 'job requests'} in bulk.
        </p>
      )}

      {isManager && selected.length > 0 && view === 'table' && (
        <div role="region" aria-label="Bulk actions" className="flex flex-wrap items-center gap-2 rounded-[3px] border-2 border-primary bg-info-subtle px-3 py-2">
          <span className="text-sm font-medium">{selected.length} selected</span>
          <StatusSelect
            value={null}
            placeholder="Set status…"
            label="Set status for selected jobs"
            onChange={(s) => {
              setStatus(selected, s)
              toast.success(`Moved ${selected.length} job${selected.length === 1 ? '' : 's'} to ${STATUS_LABEL[s]}`)
            }}
          />
          <Button variant="outline" onClick={() => setDupIds(selected)}>
            <Copy aria-hidden="true" />
            Duplicate
          </Button>
          <Button variant="destructive" onClick={() => setDeleteIds(selected)}>
            <Trash2 aria-hidden="true" />
            Delete
          </Button>
          <Button variant="ghost" onClick={() => setSelected([])} className="ml-auto">Clear selection</Button>
        </div>
      )}

      {list.length === 0 ? (
        <div className="rounded-[3px] border bg-card">
          <EmptyState
            icon={ClipboardList}
            title={visible.length === 0 ? 'No jobs yet' : 'No jobs match your filters'}
            description={
              visible.length === 0
                ? canRequest
                  ? `${isManager ? 'Create a job' : 'Request a job'} or drop video files here to get started.`
                  : 'There is nothing to show in this workspace yet.'
                : 'Try clearing the search or status filter.'
            }
            action={
              visible.length > 0 ? (
                <Button variant="outline" onClick={() => { setQuery(''); setStatusFilter('all') }}>Clear filters</Button>
              ) : undefined
            }
          />
        </div>
      ) : view === 'board' ? (
        <JobsBoard ws={ws} jobs={list} canMove={access === 'manage'} />
      ) : (
        <div className="rounded-[3px] border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                {isManager && (
                  <TableHead className="w-10">
                    <Checkbox
                      checked={allOn}
                      indeterminate={!allOn && selected.length > 0}
                      onCheckedChange={(v) => setSelected(v ? list.map((j) => j.id) : [])}
                      aria-label="Select all jobs"
                    />
                  </TableHead>
                )}
                <TableHead className="w-24">Key</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden md:table-cell">Priority</TableHead>
                <TableHead className="hidden lg:table-cell">Delivered by</TableHead>
                <TableHead className="hidden lg:table-cell">Assets</TableHead>
                {isManager && <TableHead className="w-20"><span className="sr-only">Actions</span></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((j) => (
                <TableRow key={j.id} data-state={selected.includes(j.id) ? 'selected' : undefined}>
                  {isManager && (
                    <TableCell>
                      <Checkbox
                        checked={selected.includes(j.id)}
                        onCheckedChange={(v) => setSelected((s) => (v ? [...s, j.id] : s.filter((x) => x !== j.id)))}
                        aria-label={`Select ${j.key}`}
                      />
                    </TableCell>
                  )}
                  <TableCell className="font-mono text-xs text-muted-foreground">{j.key}</TableCell>
                  <TableCell className="max-w-72 whitespace-normal">
                    <JobLink ws={ws} job={j} />
                    {j.createdByRole !== 'manager' && j.status === 'requested' && (
                      <Badge variant="outline" className="ml-2">Client request</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <StatusLozenge job={j} ws={ws} />
                      <ExemptionBadge job={j} />
                      {j.extraRequest?.status === 'pending' && <Badge variant="warning">Extra rev asked</Badge>}
                    </span>
                  </TableCell>
                  <TableCell className="hidden md:table-cell"><PriorityMenu job={j} /></TableCell>
                  <TableCell className="hidden text-muted-foreground lg:table-cell">{j.dueDate ? formatDate(j.dueDate) : '—'}</TableCell>
                  <TableCell className="hidden font-mono lg:table-cell">{j.assetIds.length}</TableCell>
                  {isManager && (
                    <TableCell>
                      <Button variant="ghost" size="icon-sm" onClick={() => setDupIds([j.id])} aria-label={`Duplicate ${j.key}`}>
                        <Copy />
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => setDeleteIds([j.id])} aria-label={`Delete ${j.key}`}>
                        <Trash2 />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {role !== 'public' && <CreateJobsDialog ws={ws} open={creating} onOpenChange={setCreating} />}
      <DuplicateDialog jobIds={dupIds} onClose={() => setDupIds(null)} onDone={() => setSelected([])} />
      <DeleteJobsDialog
        jobs={deleteIds && all.filter((j) => deleteIds.includes(j.id))}
        onClose={() => setDeleteIds(null)}
        onDone={() => setSelected((s) => s.filter((id) => !deleteIds?.includes(id)))}
      />
    </div>
  )
}
