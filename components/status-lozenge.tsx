'use client'
import { Badge } from '@/components/ui/badge'
import { STATUS_LABEL, STATUS_VARIANT, hasExemption, revisionText } from '@/lib/job-utils'
import type { Job, Priority, Workspace } from '@/lib/types'
import { cn } from '@/lib/utils'
import { ChevronsUp, ChevronUp, ChevronDown, Equal, ShieldCheck } from 'lucide-react'

import { useProjects } from '@/hooks/api/use-projects'
import { isExpress } from '@/lib/express'

export function StatusLozenge({ job, ws, showRevision = true }: { job: Job; ws: Workspace; showRevision?: boolean }) {
  const { projects } = useProjects()
  return (
    <span className="inline-flex items-center gap-1.5">
      <Badge variant={STATUS_VARIANT[job.status]}>{STATUS_LABEL[job.status]}</Badge>
      {isExpress(job, projects.find((p) => p.id === job.projectId)?.delivery) && <Badge variant="destructive">Express</Badge>}
      {job.requestDecision === 'accepted' && job.status === 'todo' && <Badge variant="success">Request approved</Badge>}
      {showRevision && (
        <span className="font-mono text-xs whitespace-nowrap text-muted-foreground">
          {job.revision === 0 && job.status !== 'approved' ? revisionText(job, ws).replace('Rev 0', 'Rev 0') : revisionText(job, ws)}
        </span>
      )}
    </span>
  )
}

export function statusLine(job: Job, ws: Workspace) {
  return `${STATUS_LABEL[job.status]} · ${revisionText(job, ws)}`
}

export function ExemptionBadge({ job, className }: { job: Job; className?: string }) {
  if (!hasExemption(job)) return null
  const reason =
    job.limitOverride?.reason ??
    (job.extraGranted > 0 ? `${job.extraGranted} extra revision${job.extraGranted > 1 ? 's' : ''} granted` : undefined)
  return (
    <Badge variant="info" className={className} title={reason}>
      <ShieldCheck aria-hidden="true" />
      Exemption
    </Badge>
  )
}

const PRIORITY_ICON: Record<Priority, { icon: typeof ChevronUp; cls: string; label: string }> = {
  urgent: { icon: ChevronsUp, cls: 'text-destructive', label: 'Urgent' },
  high: { icon: ChevronUp, cls: 'text-destructive', label: 'High' },
  medium: { icon: Equal, cls: 'text-warning', label: 'Medium' },
  low: { icon: ChevronDown, cls: 'text-primary', label: 'Low' },
}

export function PriorityLabel({ priority, iconOnly }: { priority: Priority; iconOnly?: boolean }) {
  const p = PRIORITY_ICON[priority]
  const Icon = p.icon
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <Icon className={cn('size-4', p.cls)} aria-hidden="true" />
      {iconOnly ? <span className="sr-only">{p.label} priority</span> : p.label}
    </span>
  )
}
