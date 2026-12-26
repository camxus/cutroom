'use client'
import * as React from 'react'
import { LinkedText } from '@/components/linked-text'
import { usePreview } from '@/components/preview/preview-context'
import { useAssets } from '@/hooks/api/use-assets'

export const tc = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
export const stampClass = 'rounded-[3px] bg-yellow-100 px-1 font-semibold tabular-nums text-yellow-900 hover:bg-yellow-200'

/** Highlights m:ss in text. A click seeks, or opens the job's media at that time. `links` also makes web addresses clickable. */
export function Stamped({ text, jobId, files, onSeek, links }: { text: string; jobId?: string; files?: string[]; onSeek?: (t: number) => void; links?: boolean }) {
  const { assets } = useAssets()
  const preview = usePreview()
  const media = assets
    .filter((a) => (a.kind === 'video' || a.kind === 'audio') && (files ? files.includes(a.id) : a.jobId === jobId))
    .sort((a, b) => Number(b.scope === 'deliverable') - Number(a.scope === 'deliverable') || (b.revision ?? 0) - (a.revision ?? 0))
  const stamps = (chunk: string) => chunk.split(/(\b\d{1,2}:[0-5]\d\b(?!\s?[ap]\.?m))/i).map((part, i) => {
    if (!(i % 2) || (!onSeek && !media.length)) return part
    const [m, s] = part.split(':').map(Number)
    return <button key={i} type="button" className={stampClass} onClick={(e) => { e.stopPropagation(); e.preventDefault(); if (onSeek) onSeek(m * 60 + s); else preview.open(media.map((a) => a.id), media[0].id, m * 60 + s) }}>{part}</button>
  })
  return <>{links ? <LinkedText text={text}>{stamps}</LinkedText> : stamps(text)}</>
}
