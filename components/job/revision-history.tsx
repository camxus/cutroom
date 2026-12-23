'use client'

import { Badge } from '@/components/ui/badge'
import { FileIcon } from '@/components/files/file-visuals'
import { usePreview } from '@/components/preview/preview-context'
import { useAssets } from '@/hooks/api/use-assets'
import { formatDateTime } from '@/lib/job-utils'
import { Stamped } from '@/components/stamped'
import type { Job } from '@/lib/types'

export function RevisionHistory({ job }: { job: Job }) {
  const { assets } = useAssets()
  const preview = usePreview()
  const revisions = [...job.revisions].reverse()

  return (
    <section aria-labelledby="rev-heading" className="flex flex-col gap-2">
      <h2 id="rev-heading" className="text-sm font-semibold">Revision history</h2>
      {revisions.length === 0 ? (
        <p className="rounded-[3px] border border-dashed p-4 text-sm text-muted-foreground">No revisions submitted yet.</p>
      ) : (
        <ol className="flex flex-col divide-y rounded-[3px] border bg-card">
          {revisions.map((r) => {
            const files = assets.filter((a) => r.fileIds.includes(a.id))
            return (
              <li key={r.number} className="flex flex-col gap-2 p-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge variant="neutral" className="font-mono">Rev {r.number}</Badge>
                  <span className="text-muted-foreground">
                    Submitted by <span className="font-medium text-foreground">{r.submittedBy}</span> · {formatDateTime(r.submittedAt)}
                  </span>
                  {r.decision?.type === 'approved' && <Badge variant="success">Approved</Badge>}
                  {r.decision?.type === 'changes_requested' && <Badge variant="danger">Changes requested</Badge>}
                  {!r.decision && r.number === job.revision && job.status === 'for_review' && <Badge variant="warning">Awaiting review</Badge>}
                </div>
                {r.note && <p className="text-sm leading-relaxed text-pretty"><Stamped text={r.note} files={r.fileIds} /></p>}
                {files.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5">
                    {files.map((f) => (
                      <li key={f.id}>
                        <button
                          type="button"
                          onClick={() => preview.open(files.map((x) => x.id), f.id)}
                          className="inline-flex max-w-64 items-center gap-1.5 rounded-[3px] border bg-background px-2 py-1 text-xs hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
                        >
                          <FileIcon asset={f} className="size-3.5" />
                          <span className="truncate">{f.name}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {r.decision && (
                  <p className="border-l-2 pl-3 text-sm leading-relaxed text-muted-foreground">
                    <span className="font-medium text-foreground">{r.decision.by}</span>{' '}
                    {r.decision.type === 'approved' ? 'approved' : 'requested changes'} · {formatDateTime(r.decision.at)}
                    {r.decision.note && <span className="mt-1 block text-foreground">&ldquo;<Stamped text={r.decision.note} files={r.fileIds} />&rdquo;</span>}
                  </p>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
