'use client'

import Link from 'next/link'
import { PublicAssetList } from '@/components/public/public-assets'
import { PublicShell } from '@/components/public/public-shell'

export function PublicDeliverablesPage({ slug }: { slug: string }) {
  return (
    <PublicShell slug={slug} crumb="Deliverables">
      {(data) => {
        const { project, jobs } = data
        const assets = data.assets.filter((asset) => asset.scope === 'deliverable')
        const jobMap = new Map(jobs.map((job) => [job.id, job]))
        const grouped = jobs
          .map((job) => ({ job, assets: assets.filter((asset) => asset.jobId === job.id) }))
          .filter((group) => group.assets.length > 0)
        const unlinked = assets.filter((asset) => !asset.jobId || !jobMap.has(asset.jobId))
        return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Link href={`/p/${slug}`} className="text-sm text-primary hover:underline">
              ← {project.name}
            </Link>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight">All deliverables</h1>
            <p className="text-sm text-muted-foreground">Every delivered file across this project, tagged by revision.</p>
          </div>
          <span className="text-xs text-muted-foreground">{assets.length} files</span>
        </div>

        {grouped.length === 0 && unlinked.length === 0 ? (
          <div className="rounded-[3px] border border-dashed p-10 text-center text-sm text-muted-foreground">No deliverables yet.</div>
        ) : (
          <div className="flex flex-col gap-6">
            {grouped.map(({ job, assets: jobAssets }) => (
              <section key={job.id} className="flex flex-col gap-3">
                <Link href={`/p/${slug}/jobs/${job.id}`} className="w-fit text-sm font-medium text-primary hover:underline">
                  {job.key} {job.title}
                </Link>
                <PublicAssetList assets={jobAssets} jobs={jobMap} slug={slug} />
              </section>
            ))}
            {unlinked.length > 0 && (
              <section className="flex flex-col gap-3">
                <h2 className="text-base font-semibold">Other files</h2>
                <PublicAssetList assets={unlinked} jobs={jobMap} slug={slug} />
              </section>
            )}
          </div>
        )}
      </div>
        )
      }}
    </PublicShell>
  )
}
