'use client'

import { Repeat } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useRecurrences } from '@/hooks/api/use-recurrences'
import { useProjects } from '@/hooks/api/use-projects'
import { formatDate } from '@/lib/job-utils'

const LABEL = { week: 'Weekly', '2weeks': 'Every 2 weeks', month: 'Monthly' }

export function RecurringList({ wsId }: { wsId: string }) {
  const { recurrences, stop } = useRecurrences(wsId)
  const { projects } = useProjects(wsId)
  if (!recurrences.length) return null
  return (
    <details className="rounded-[3px] border bg-card text-sm">
      <summary className="cursor-pointer px-4 py-2 font-semibold">Recurring jobs ({recurrences.length})</summary>
      <ul className="divide-y border-t">
        {recurrences.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-2 px-4 py-2">
            <Repeat className="size-4 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">
              {r.title} <span className="text-muted-foreground">· {LABEL[r.every]} from {formatDate(r.startDate)} · {projects.find((p) => p.id === r.projectId)?.name}</span>
            </span>
            <Button variant="outline" size="sm" onClick={() => stop(r.id).then((ok) => ok !== undefined && toast.success('Stopped. Jobs already created were kept.'))}>Stop repeating</Button>
          </li>
        ))}
      </ul>
    </details>
  )
}
