'use client'

import * as React from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Repeat } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { StatusLozenge } from '@/components/status-lozenge'
import { useJobs } from '@/hooks/api/use-jobs'
import { generalId, useProjects } from '@/hooks/api/use-projects'
import { formatDate } from '@/lib/job-utils'
import type { Job, Workspace } from '@/lib/types'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
/** YYYY-MM-DD in local time, matching how delivery dates are stored. */
const iso = (d: Date) => d.toLocaleDateString('en-CA')

export function ContentCalendar({ ws }: { ws: Workspace }) {
  const { jobs } = useJobs(ws.id)
  const { projects } = useProjects(ws.id)
  const [project, setProject] = React.useState('all')
  const [month, setMonth] = React.useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))

  const shown = jobs.filter((j) => j.requestDecision !== 'declined' && (project === 'all' || (j.projectId ?? generalId(ws.id)) === project))
  const byDay = new Map<string, Job[]>()
  for (const j of shown) if (j.dueDate) byDay.set(j.dueDate.slice(0, 10), [...(byDay.get(j.dueDate.slice(0, 10)) ?? []), j])
  const undated = shown.filter((j) => !j.dueDate)

  // Whole weeks, Monday first, covering the month.
  const lead = (month.getDay() + 6) % 7
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cells = Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i - lead + 1))
  const today = iso(new Date())
  const move = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1))
  const title = month.toLocaleDateString('en-CA', { month: 'long', year: 'numeric' })
  const items = { all: 'All projects', ...Object.fromEntries(projects.map((p) => [p.id, p.name])) }

  const chip = (j: Job) => (
    <Link key={j.id} href={`/job?ws=${ws.id}&job=${j.id}`} className="flex min-w-0 flex-col items-start gap-1 rounded-[3px] border bg-card p-1.5 text-xs hover:bg-muted">
      <span className="flex w-full min-w-0 items-center gap-1">
        {j.recurring && <Repeat className="size-3 shrink-0 text-muted-foreground" aria-label="Recurring" />}
        <span className="truncate font-medium" title={`${j.key} ${j.title}`}>{j.title}</span>
      </span>
      <StatusLozenge job={j} ws={ws} showRevision={false} />
    </Link>
  )

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon-sm" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft aria-hidden="true" /></Button>
        <Button variant="outline" size="icon-sm" aria-label="Next month" onClick={() => move(1)}><ChevronRight aria-hidden="true" /></Button>
        <Button variant="outline" size="sm" onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>Today</Button>
        <h2 className="text-base font-semibold" aria-live="polite">{title}</h2>
        <div className="ml-auto">
          <Select value={project} onValueChange={(v) => v && setProject(String(v))} items={items}>
            <SelectTrigger className="h-8 w-56" aria-label="Filter by project"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(items).map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>

      {/* Month grid on wider screens; a list of busy days on phones. */}
      <div className="hidden overflow-hidden rounded-[3px] border md:block">
        <div className="grid grid-cols-7 bg-secondary text-xs font-semibold text-muted-foreground">
          {DAYS.map((d) => <div key={d} className="px-2 py-1.5">{d}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-px bg-border">
          {cells.map((d) => (
            <div key={iso(d)} className={`flex min-h-28 min-w-0 flex-col gap-1 p-1 ${d.getMonth() === month.getMonth() ? 'bg-background' : 'bg-muted text-muted-foreground'}`}>
              <span className={`w-fit rounded-full px-1.5 text-xs ${iso(d) === today ? 'bg-primary font-semibold text-primary-foreground' : ''}`}>{d.getDate()}</span>
              {byDay.get(iso(d))?.map(chip)}
            </div>
          ))}
        </div>
      </div>
      <ul className="flex flex-col gap-3 md:hidden">
        {cells.filter((d) => d.getMonth() === month.getMonth() && byDay.has(iso(d))).map((d) => (
          <li key={iso(d)} className="flex flex-col gap-1">
            <h3 className="text-xs font-semibold text-muted-foreground">{formatDate(iso(d))}</h3>
            {byDay.get(iso(d))!.map(chip)}
          </li>
        ))}
        {!cells.some((d) => d.getMonth() === month.getMonth() && byDay.has(iso(d))) && <li className="text-sm text-muted-foreground">Nothing to deliver this month.</li>}
      </ul>

      {undated.length > 0 && (
        <section className="flex flex-col gap-2" aria-label="Jobs without a delivery date">
          <h3 className="text-sm font-semibold">No delivery date ({undated.length})</h3>
          <div className="grid gap-1 sm:grid-cols-3 lg:grid-cols-5">{undated.map(chip)}</div>
        </section>
      )}
    </div>
  )
}
