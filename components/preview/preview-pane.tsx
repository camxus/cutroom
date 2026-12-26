'use client'
import { AppDialog } from '@/components/app-dialog'

import * as React from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Download, ExternalLink, Link2, X, AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { usePreview } from './preview-context'
import { usePreviewLink } from './use-preview-link'
import { useJobs } from '@/hooks/api/use-jobs'
import { useAssets } from '@/hooks/api/use-assets'
import { openExternal } from '@/lib/native'
import { WithComments } from './video-comments'
import { DialogTitle } from '@/components/ui/dialog'
import { KIND_LABEL, formatBytes, formatDateTime, formatDuration } from '@/lib/job-utils'
import { downloadAsset } from '@/lib/download'
import type { Asset } from '@/lib/types'
import { DefaultLogo, FileIcon } from '@/components/files/file-visuals'

function MediaView({ asset, onError }: { asset: Asset; onError: () => void }) {
  if (asset.kind === 'photo') {
    return (
      <div className="relative min-h-0 flex-1 bg-secondary max-lg:h-[60dvh] max-lg:flex-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={asset.url}
          alt={asset.name}
          onError={onError}
          className="absolute inset-0 size-full object-contain"
        />
      </div>
    )
  }
  if (asset.kind === 'document' && !asset.excerpt) {
    return (
      <div className="flex flex-col items-center gap-3 bg-secondary p-8 text-center">
        <DefaultLogo className="size-20" />
        <p className="text-sm text-muted-foreground">No preview for this format. Download it to open it.</p>
      </div>
    )
  }
  if (asset.kind === 'document') {
    const isPdfLike = asset.mime === 'application/pdf' || /\.pdf$/i.test(asset.name)
    return (
      <div className="flex flex-col bg-secondary p-4">
        <div className="mx-auto w-full max-w-md bg-card p-6 shadow-sm ring-1 ring-border">
          {isPdfLike && (
            <p className="mb-3 font-mono text-[11px] text-muted-foreground">
              Page 1 of {asset.pages ?? 1}
            </p>
          )}
          <pre className="font-sans text-[13px] leading-relaxed whitespace-pre-wrap text-foreground">
            {asset.excerpt ?? 'Preview not available for this file type.'}
          </pre>
        </div>
      </div>
    )
  }
  return (
    <div className="flex flex-col items-start gap-3 bg-secondary p-6">
      <span className="flex size-10 items-center justify-center rounded-[3px] bg-card ring-1 ring-border">
        <Link2 className="size-5 text-primary" aria-hidden="true" />
      </span>
      <div className="flex flex-col gap-1">
        <p className="font-medium">{asset.name}</p>
        <p className="font-mono text-xs break-all text-muted-foreground">{asset.url}</p>
      </div>
      <Button
        variant="outline"
        size="sm"
        render={<a href={asset.url} target="_blank" rel="noopener noreferrer" onClick={(e) => { e.preventDefault(); void openExternal(asset.url!) }} />}
        nativeButton={false}
      >
        <ExternalLink aria-hidden="true" />
        Open in {asset.linkProvider ?? 'new tab'}
      </Button>
    </div>
  )
}

function PreviewBody() {
  const { state, close, step } = usePreview()
  const { jobs } = useJobs()
  const { assets } = useAssets()
  const [failed, setFailed] = React.useState(false)
  const headingRef = React.useRef<HTMLHeadingElement>(null)

  const asset = state ? assets.find((a) => a.id === state.ids[state.index]) : undefined

  React.useEffect(() => {
    setFailed(false)
    headingRef.current?.focus()
  }, [asset?.id])

  if (!state) return null
  if (!asset) {
    return (
      <aside aria-label="File preview" className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
        <p className="font-medium">File not found</p>
        <p className="text-muted-foreground">It may have been removed.</p>
        <Button variant="outline" size="sm" onClick={close}>Close preview</Button>
      </aside>
    )
  }

  const job = asset.jobId ? jobs.find((j) => j.id === asset.jobId) : undefined
  const usedIn = jobs.filter((j) => j.assetIds.includes(asset.id))
  const total = state.ids.length

  return (
    <aside
      aria-label="File preview"
      className="flex h-full min-h-0 flex-col bg-card"
      onKeyDown={(e) => {
        if (e.target instanceof HTMLVideoElement || e.target instanceof HTMLTextAreaElement || (e.target instanceof HTMLInputElement && e.target.type === 'range')) return
        if (e.key === 'ArrowRight' && !(e.target instanceof HTMLInputElement)) step(1)
        if (e.key === 'ArrowLeft' && !(e.target instanceof HTMLInputElement)) step(-1)
      }}
    >
      <div className="flex h-12 shrink-0 items-center gap-2 border-b px-3">
        <FileIcon asset={asset} />
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="min-w-0 flex-1 truncate text-sm font-semibold outline-none"
        >
          {asset.name}
        </h2>
        <span className="font-mono text-xs text-muted-foreground" aria-live="polite">
          {state.index + 1} / {total}
        </span>
        <Button variant="ghost" size="icon-sm" onClick={() => step(-1)} disabled={state.index === 0} aria-label="Previous file">
          <ChevronLeft />
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={() => step(1)} disabled={state.index >= total - 1} aria-label="Next file">
          <ChevronRight />
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={close} aria-label="Close preview">
          <X />
        </Button>
      </div>

      <WithComments key={asset.id} asset={asset} start={state.t} focus={state.comment} onError={() => setFailed(true)}
        media={failed ? <div className="flex flex-col items-center gap-3 p-6 text-center"><DefaultLogo className="size-20" /><p>This file could not be shown. Try downloading it.</p></div> : <MediaView asset={asset} onError={() => setFailed(true)} />}>
        <div className="flex flex-col gap-4 p-4">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => downloadAsset(asset)}>
              {asset.kind === 'link' ? <ExternalLink aria-hidden="true" /> : <Download aria-hidden="true" />}
              {asset.kind === 'link' ? 'Open link' : 'Download'}
            </Button>
          </div>

          <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm wrap-anywhere">
            <dt className="text-muted-foreground">Type</dt>
            <dd>{KIND_LABEL[asset.kind]}</dd>
            <dt className="text-muted-foreground">Source</dt>
            <dd>
              {asset.scope === 'master' ? (
                <Badge variant="info">Master bucket</Badge>
              ) : asset.scope === 'deliverable' ? (
                <Badge variant="success">Deliverable</Badge>
              ) : (
                <Badge variant="neutral">Job bucket</Badge>
              )}
            </dd>
            {asset.revision !== undefined && (
              <>
                <dt className="text-muted-foreground">Revision</dt>
                <dd className="font-mono">Rev {asset.revision}</dd>
              </>
            )}
            {job && (
              <>
                <dt className="text-muted-foreground">Job</dt>
                <dd>
                  <Link href={`/job?ws=${job.workspaceId}&job=${job.id}`} className="text-primary hover:underline">
                    {job.key} · {job.title}
                  </Link>
                </dd>
              </>
            )}
            {asset.category && (
              <>
                <dt className="text-muted-foreground">Category</dt>
                <dd>{asset.category}</dd>
              </>
            )}
            {asset.kind !== 'link' && (
              <>
                <dt className="text-muted-foreground">Size</dt>
                <dd className="font-mono">{formatBytes(asset.sizeBytes)}</dd>
              </>
            )}
            {asset.durationSec ? (
              <>
                <dt className="text-muted-foreground">Duration</dt>
                <dd className="font-mono">{formatDuration(asset.durationSec)}</dd>
              </>
            ) : null}
            <dt className="text-muted-foreground">Added by</dt>
            <dd>{asset.uploadedBy}</dd>
            <dt className="text-muted-foreground">Added</dt>
            <dd>{formatDateTime(asset.uploadedAt)}</dd>
            {asset.scope === 'master' && usedIn.length > 0 && (
              <>
                <dt className="text-muted-foreground">Linked in</dt>
                <dd>{usedIn.map((j) => j.key).join(', ')}</dd>
              </>
            )}
          </dl>
        </div>
      </WithComments>
    </aside>
  )
}

export function PreviewPane() {
  const { state, close } = usePreview()
  usePreviewLink()
  return (
    <AppDialog open={!!state} onOpenChange={(o) => !o && close()} className="flex h-[90dvh] w-[90vw] max-w-[90vw] flex-col gap-0 overflow-hidden rounded-[3px] p-0 sm:max-w-[90vw]" showCloseButton={false} fill>
        <DialogTitle className="sr-only">File preview</DialogTitle>
        <PreviewBody />
      </AppDialog>
  )
}
