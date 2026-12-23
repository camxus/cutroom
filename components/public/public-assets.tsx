import Link from 'next/link'
import { Download, ExternalLink } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FileIcon, FileThumb } from '@/components/files/file-visuals'
import { downloadPublicAsset } from '@/lib/download'
import { formatBytes, formatDate } from '@/lib/job-utils'
import type { Asset, Job } from '@/lib/types'
import { cn } from '@/lib/utils'

export function PublicAssetList({
  assets,
  jobs,
  slug,
  compact = false,
}: {
  assets: Asset[]
  jobs?: Map<string, Job>
  slug?: string
  compact?: boolean
}) {
  if (!assets.length) {
    return <div className="rounded-[3px] border border-dashed p-6 text-center text-sm text-muted-foreground">No files here yet.</div>
  }
  return (
    <ul className={cn('grid gap-3', compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3')}>
      {assets.map((asset) => {
        const job = asset.jobId ? jobs?.get(asset.jobId) : undefined
        return (
          <li key={asset.id} className="flex flex-col gap-2 rounded-[3px] border bg-card p-3">
            <div className="flex gap-3">
              <div className="size-14 shrink-0 overflow-hidden rounded-[3px] border bg-secondary">
                <FileThumb asset={asset} />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <div className="min-w-0">
                    {job && slug ? (
                      <Link href={`/p/${slug}/jobs/${job.id}`} className="truncate text-xs font-mono text-primary hover:underline">
                        {job.key}
                      </Link>
                    ) : job ? (
                      <span className="truncate font-mono text-xs text-muted-foreground">{job.key}</span>
                    ) : null}
                    <p className="truncate text-sm font-medium">{asset.name}</p>
                  </div>
                  <Button variant="ghost" size="icon-sm" onClick={() => downloadPublicAsset(asset)} aria-label={`Download ${asset.name}`}>
                    {asset.kind === 'link' ? <ExternalLink /> : <Download />}
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <Badge variant="neutral">{asset.kind}</Badge>
                  {asset.revision !== undefined && <span className="font-mono">Rev {asset.revision}</span>}
                  {asset.sizeBytes !== undefined && <span>{formatBytes(asset.sizeBytes)}</span>}
                  <span>{formatDate(asset.uploadedAt)}</span>
                </div>
                {asset.kind === 'link' && asset.url && (
                  <a href={asset.url} target="_blank" rel="noreferrer" className="truncate text-xs text-primary hover:underline">
                    {asset.linkProvider ?? 'Open link'}
                  </a>
                )}
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

