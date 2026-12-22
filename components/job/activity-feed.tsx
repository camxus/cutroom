'use client'
import { Stamped } from '@/components/stamped'

import * as React from 'react'
import { Button } from '@/components/ui/button'
import { formatDateTime } from '@/lib/job-utils'
import type { Job } from '@/lib/types'

export function ActivityFeed({ job }: { job: Job }) {
  const [all, setAll] = React.useState(false)
  const list = all ? job.activity : job.activity.slice(0, 8)
  return (
    <section aria-labelledby="activity-heading" className="flex flex-col gap-2 rounded-[3px] border bg-card p-4">
      <h2 id="activity-heading" className="text-sm font-semibold">Activity</h2>
      {job.activity.length === 0 ? (
        <p className="text-sm text-muted-foreground">No activity yet.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {list.map((a) => (
            <li key={a.id} className="flex gap-2 text-sm">
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-[11px] font-semibold uppercase">
                {a.by.slice(0, 1)}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="leading-relaxed text-pretty">
                  <span className="font-medium">{a.by}</span> <Stamped text={a.text} jobId={job.id} />
                </span>
                <time dateTime={a.at} className="text-xs text-muted-foreground">{formatDateTime(a.at)}</time>
              </span>
            </li>
          ))}
        </ol>
      )}
      {job.activity.length > 8 && (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => setAll((v) => !v)}>
          {all ? 'Show less' : `Show all ${job.activity.length}`}
        </Button>
      )}
    </section>
  )
}
