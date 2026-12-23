'use client'

import * as React from 'react'
import { ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { useJobActions } from '@/hooks/api/use-jobs'
import { effectiveLimit } from '@/lib/job-utils'
import type { Job, Workspace } from '@/lib/types'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'

type Mode = 'default' | 'count' | 'unlimited'

export function RevisionLimitControl({ job, ws }: { job: Job; ws: Workspace }) {
  const { setLimitOverride } = useJobActions()
  const current: Mode = job.limitOverride?.type ?? 'default'
  const [editing, setEditing] = React.useState(false)
  const [mode, setMode] = React.useState<Mode>(current)
  const [count, setCount] = React.useState(String(job.limitOverride?.type === 'count' ? job.limitOverride.value : ws.defaultRevisionLimit + 1))
  const [reason, setReason] = React.useState(job.limitOverride?.reason ?? '')
  const limit = effectiveLimit(job, ws)
  const countNum = Number(count)
  const countValid = Number.isInteger(countNum) && countNum >= 0 && countNum <= 50

  return (
    <section aria-labelledby="limit-heading" className="flex flex-col gap-3 rounded-[3px] border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="limit-heading" className="text-sm font-semibold">Revision limit</h2>
        {job.limitOverride && <Badge variant="warning"><ShieldCheck aria-hidden="true" />Exemption</Badge>}
      </div>
      <p className="text-sm">
        <span className="font-mono text-lg font-semibold">{limit === null ? '∞' : limit}</span>{' '}
        <span className="text-muted-foreground">
          {job.limitOverride ? 'override' : `workspace default`}
          {job.extraGranted > 0 && ` · includes ${job.extraGranted} extra granted`}
        </span>
      </p>
      {job.limitOverride?.reason && !editing && (
        <p className="text-xs leading-relaxed text-muted-foreground">Reason: {job.limitOverride.reason}</p>
      )}
      {!editing ? (
        <Button variant="outline" size="sm" className="self-start" onClick={() => { setMode(current); setEditing(true) }}>
          Change limit
        </Button>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (mode === 'count' && !countValid) return
            setLimitOverride(
              job.id,
              mode === 'default'
                ? null
                : mode === 'unlimited'
                  ? { type: 'unlimited', reason: reason.trim() || undefined }
                  : { type: 'count', value: countNum, reason: reason.trim() || undefined }
            )
            toast.success('Revision limit updated')
            setEditing(false)
          }}
        >
          <fieldset className="flex flex-col gap-1.5">
            <legend className="sr-only">Limit type</legend>
            {(
              [
                ['default', `Workspace default (${ws.defaultRevisionLimit})`],
                ['count', 'Custom number'],
                ['unlimited', 'Unlimited'],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className={cn('flex cursor-pointer items-center gap-2 rounded-[3px] px-1 py-0.5 text-sm has-focus-visible:ring-2 has-focus-visible:ring-ring')}>
                <input type="radio" name="limit-mode" checked={mode === value} onChange={() => setMode(value)} className="size-4 accent-primary" />
                {label}
              </label>
            ))}
          </fieldset>
          {mode === 'count' && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="limit-count">Maximum revisions</Label>
              <Input id="limit-count" type="number" min={0} max={50} value={count} onChange={(e) => setCount(e.target.value)} aria-invalid={!countValid} className="w-24 font-mono" />
            </div>
          )}
          {mode !== 'default' && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="limit-reason-input">Reason (optional)</Label>
              <Input id="limit-reason-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Hero film, extended scope" />
            </div>
          )}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={mode === 'count' && !countValid}>Save</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </form>
      )}
    </section>
  )
}
