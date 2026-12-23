'use client'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { PriorityLabel } from '@/components/status-lozenge'
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { DAY_OPTIONS, dayLabels, estimate, typesOf } from '@/lib/estimates'
import { PRIORITY_LABEL } from '@/lib/job-utils'
import { generalId, useProjects } from '@/hooks/api/use-projects'
import { useWorkspaces } from '@/hooks/api/use-workspaces'
import { useAccess } from '@/hooks/api/use-access'
import { useJobActions } from '@/hooks/api/use-jobs'
import type { Job, Priority } from '@/lib/types'

function useJobAccess(job: Job) {
  const { workspaces } = useWorkspaces()
  const { accessForProject } = useAccess()
  const ws = workspaces.find((w) => w.id === job.workspaceId)
  return ws ? accessForProject(ws, job.projectId ?? generalId(ws.id)) : 'none'
}

export function PriorityMenu({ job, iconOnly }: { job: Job; iconOnly?: boolean }) {
  const { updateJob } = useJobActions()
  const access = useJobAccess(job)
  if (access !== 'manage') return <PriorityLabel priority={job.priority} iconOnly={iconOnly} />
  return (
    <span onClick={(e) => e.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger className="rounded-[3px] px-1 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Change priority, ${PRIORITY_LABEL[job.priority]}`}>
          <PriorityLabel priority={job.priority} iconOnly={iconOnly} />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-36">
          <DropdownMenuRadioGroup value={job.priority} onValueChange={(v) => updateJob(job.id, { priority: v as Priority }, `changed priority to ${PRIORITY_LABEL[v as Priority]}`)}>
            {(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => <DropdownMenuRadioItem key={p} value={p} closeOnClick><PriorityLabel priority={p} /></DropdownMenuRadioItem>)}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  )
}

export function Choice({ label, value, items, onChange, className }: { label: string; value: string; items: Record<string, string>; onChange: (v: string) => void; className?: string }) {
  return (
    <Select value={value} items={items} onValueChange={(v) => v && onChange(String(v))}>
      <SelectTrigger className={`h-8 ${className ?? ''}`} aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent>{Object.entries(items).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
    </Select>
  )
}

/** Job type and delivery estimate. Managers can change both. */
export function JobEstimate({ job }: { job: Job }) {
  const { updateJob } = useJobActions()
  const { projects } = useProjects(job.workspaceId)
  const manage = useJobAccess(job) === 'manage'
  const project = projects.find((p) => p.id === (job.projectId ?? generalId(job.workspaceId)))
  const e = estimate(job, project?.jobTypes)
  const type = job.type ?? 'other'
  const names = Object.fromEntries(typesOf(project).map((t) => [t.id, t.name]))
  if (!names[type]) names[type] = 'Removed type'
  if (!manage) return <span className="text-xs text-muted-foreground">{names[type]} · est. {e.label}</span>
  const days = DAY_OPTIONS.includes(e.days) ? dayLabels : { ...dayLabels, [e.days]: `${e.days} days` }
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <Choice label={`Job type for ${job.key}`} value={type} items={names} className="w-40" onChange={(v) => updateJob(job.id, { type: v, estimateDays: undefined }, 'changed the job type')} />
      <Choice label={`Estimate for ${job.key}`} value={String(e.days)} items={days} className="w-24" onChange={(v) => updateJob(job.id, { estimateDays: Number(v) }, 'changed the estimate')} />
      est. {e.label}
    </span>
  )
}

/** Managers approve or decline a pending client request. */
export function RequestActions({ job }: { job: Job }) {
  const { resolveJobRequest } = useJobActions()
  if (useJobAccess(job) !== 'manage' || job.status !== 'requested' || job.requestDecision) return null
  return (
    <span className="inline-flex gap-1" onClick={(e) => e.stopPropagation()}>
      <Button size="sm" variant="outline" onClick={() => { resolveJobRequest(job.id, false).then((ok) => ok !== undefined && toast.message(`Declined ${job.key}`)) }}>Decline</Button>
      <Button size="sm" onClick={() => { resolveJobRequest(job.id, true).then((ok) => ok !== undefined && toast.success(`Approved ${job.key}`)) }}>Approve</Button>
    </span>
  )
}
