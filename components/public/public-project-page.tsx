'use client'

import { Globe } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { StatusLozenge } from '@/components/status-lozenge'
import { PublicAssetList } from '@/components/public/public-assets'
import { PublicShell } from '@/components/public/public-shell'

export function PublicProjectPage({ slug }: { slug: string }) {
  return (
    <PublicShell slug={slug}>
      {(data) => {
        const ws = data.workspace
        const jobs = data.jobs
        const deliverables = data.assets.filter((asset) => asset.scope === 'deliverable')
        const jobMap = new Map(jobs.map((job) => [job.id, job]))
        const updates = data.project.updates ?? []
        return (
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-2 rounded-[3px] border bg-card p-4 md:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-muted-foreground">Project {data.project.number}</span>
            <Badge variant="info"><Globe className="size-3" /> Public</Badge>
            <Badge variant="neutral">View only</Badge>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{data.project.name}</h1>
          {data.project.description && <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{data.project.description}</p>}
          {data.project.notes && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{data.project.notes}</p>}
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">Jobs</h2>
              <p className="text-xs text-muted-foreground">{jobs.length} {jobs.length === 1 ? 'job' : 'jobs'}</p>
            </div>
            <a className="text-sm text-primary hover:underline" href={`/p/${slug}/deliverables`}>
              All deliverables ({deliverables.length})
            </a>
          </div>
          {jobs.length === 0 ? (
            <div className="rounded-[3px] border border-dashed p-8 text-center text-sm text-muted-foreground">No jobs in this project yet.</div>
          ) : (
            <ul className="divide-y rounded-[3px] border bg-card">
              {jobs.map((job) => (
                <li key={job.id}>
                  <a href={`/p/${slug}/jobs/${job.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-accent/40">
                    <span className="w-16 shrink-0 font-mono text-xs text-muted-foreground">{job.key}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{job.title}</span>
                    <StatusLozenge job={job} ws={ws} />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">Deliverables</h2>
              <p className="text-xs text-muted-foreground">Files delivered for this project.</p>
            </div>
            <a className="text-sm text-primary hover:underline" href={`/p/${slug}/deliverables`}>
              View all
            </a>
          </div>
          <PublicAssetList assets={deliverables} jobs={jobMap} slug={slug} compact />
        </section>

        {updates.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="text-base font-semibold">Updates</h2>
            <ul className="flex flex-col gap-2">
              {updates.map((update) => (
                <li key={update.at} className="text-sm text-muted-foreground">
                  <span className="mr-2 font-mono text-xs">{new Date(update.at).toLocaleDateString()}</span>
                  {update.text}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
        )
      }}
    </PublicShell>
  )
}
