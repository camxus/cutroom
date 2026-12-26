'use client'

import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { LinkedText } from '@/components/linked-text'
import { Badge } from '@/components/ui/badge'
import { StatusLozenge } from '@/components/status-lozenge'
import { PublicAssetList } from '@/components/public/public-assets'
import { PublicShell } from '@/components/public/public-shell'
import { formatDate } from '@/lib/job-utils'

export function PublicJobPage({ slug, jobId }: { slug: string; jobId: string }) {
  return (
    <PublicShell slug={slug} crumb="Job">
      {(data) => {
        const { workspace, project } = data
        const job = data.jobs.find((j) => j.id === jobId)
        if (!job) return <p className="text-sm text-muted-foreground">This job is not part of the shared project.</p>
        const assets = data.assets.filter((a) => a.jobId === job.id || job.assetIds.includes(a.id))
        const threads = new Set([job.id, ...assets.map((a) => a.id)])
        const comments = data.comments.filter((c) => threads.has(c.thread))
        return (
      <div className="flex flex-col gap-6">
        <div>
          <Link href={`/p/${slug}`} className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            {project.name}
          </Link>
          <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="font-mono text-xs text-muted-foreground">{job.key}</p>
              <h1 className="text-2xl font-semibold tracking-tight">{job.title}</h1>
            </div>
            <StatusLozenge job={job} ws={workspace} />
          </div>
          {job.description && <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{job.description}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="neutral">{job.priority}</Badge>
            {job.assignee && <span>Assigned {job.assignee}</span>}
            {job.dueDate && <span>Delivered by {job.dueDate}</span>}
            {job.revision > 0 && <span>Rev {job.revision}</span>}
          </div>
        </div>

        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">Files</h2>
          <PublicAssetList assets={assets} jobs={new Map([[job.id, job]])} slug={slug} />
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">Revisions</h2>
          {job.revisions.length === 0 ? (
            <div className="rounded-[3px] border border-dashed p-6 text-center text-sm text-muted-foreground">No revisions yet.</div>
          ) : (
            <ol className="flex flex-col gap-2">
              {job.revisions.map((revision) => (
                <li key={revision.number} className="rounded-[3px] border bg-card p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium">Rev {revision.number}</p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {revision.decision && <Badge variant={revision.decision.type === 'approved' ? 'success' : 'destructive'}>{revision.decision.type === 'approved' ? 'Approved' : 'Changes requested'}</Badge>}
                      <span>{formatDate(revision.submittedAt)}</span>
                    </div>
                  </div>
                  {revision.note && <p className="mt-1 text-sm text-muted-foreground">{revision.note}</p>}
                  {revision.decision?.note && <p className="mt-1 text-sm text-muted-foreground">Decision: {revision.decision.note}</p>}
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">Comments</h2>
          {comments.length === 0 ? (
            <div className="rounded-[3px] border border-dashed p-6 text-center text-sm text-muted-foreground">No comments yet.</div>
          ) : (
            <ul className="flex flex-col gap-2">
              {comments.map((comment) => (
                <li key={comment.id} className="min-w-0 rounded-[3px] border bg-card p-3 wrap-anywhere">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">{comment.by}</span>
                    <span>{formatDate(comment.createdAt)}</span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm"><LinkedText text={comment.text} /></p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
        )
      }}
    </PublicShell>
  )
}
