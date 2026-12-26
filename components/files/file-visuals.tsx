'use client'
import * as React from 'react'
import { AudioLines, FileText, Film, Image as ImageIcon, Link2, Play } from 'lucide-react'
import type { Asset } from '@/lib/types'
import { cn } from '@/lib/utils'
import { formatDuration } from '@/lib/job-utils'

export const KIND_ICON = {
  video: Film,
  audio: AudioLines,
  document: FileText,
  photo: ImageIcon,
  link: Link2,
} as const

export function FileIcon({ asset, className }: { asset: Asset; className?: string }) {
  const Icon = KIND_ICON[asset.kind]
  return <Icon className={cn('size-4 text-muted-foreground', className)} aria-hidden="true" />
}

/** Shown when a file's format has no preview. */
export function DefaultLogo({ className }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/icon.svg" alt="" className={cn('size-12 opacity-70', className)} />
}

export function FileThumb({ asset, className }: { asset: Asset; className?: string }) {
  const img = asset.kind === 'photo' ? asset.url : asset.kind === 'video' ? asset.poster : undefined
  // A photo or video the browser cannot decode (HEIC, TIFF and the like).
  const [broken, setBroken] = React.useState<string>()
  // Videos have no stored poster, so the browser draws a frame from the file itself.
  const frame = asset.kind === 'video' && !img && asset.url ? `${asset.url}#t=0.1` : undefined
  const isPdf = asset.mime === 'application/pdf' || /\.pdf$/i.test(asset.name)
  return (
    <div className={cn('relative flex aspect-video items-center justify-center overflow-hidden bg-secondary', className)}>
      {img && broken !== img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt="" className="size-full object-contain" loading="lazy" onError={() => setBroken(img)} />
      ) : frame && broken !== frame ? (
        <video src={frame} muted playsInline preload="metadata" tabIndex={-1} aria-hidden="true" className="pointer-events-none size-full object-contain" onError={() => setBroken(frame)} />
      ) : asset.kind === 'photo' || (asset.kind === 'document' && !asset.excerpt && !isPdf) ? (
        <DefaultLogo />
      ) : asset.kind === 'document' ? (
        <div className="flex size-full flex-col gap-1 overflow-hidden bg-card p-3 text-left">
          <FileText className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <p className="line-clamp-4 font-mono text-[10px] leading-snug text-muted-foreground">
            {asset.excerpt ?? 'No preview available'}
          </p>
        </div>
      ) : asset.kind === 'audio' ? (
        <AudioLines className="size-8 text-primary" aria-hidden="true" />
      ) : asset.kind === 'link' ? (
        <div className="flex flex-col items-center gap-1 text-muted-foreground">
          <Link2 className="size-6" aria-hidden="true" />
          <span className="text-xs font-medium">{asset.linkProvider}</span>
        </div>
      ) : (
        <Film className="size-6 text-muted-foreground" aria-hidden="true" />
      )}
      {asset.kind === 'video' && (
        <>
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="flex size-8 items-center justify-center rounded-full bg-foreground/70 text-background">
              <Play className="size-4 translate-x-px fill-current" aria-hidden="true" />
            </span>
          </span>
          {asset.durationSec ? (
            <span className="absolute right-1.5 bottom-1.5 rounded-[3px] bg-foreground/80 px-1 font-mono text-[10px] text-background">
              {formatDuration(asset.durationSec)}
            </span>
          ) : null}
        </>
      )}
    </div>
  )
}
