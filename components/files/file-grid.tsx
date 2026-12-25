'use client'

import * as React from 'react'
import { Download, ExternalLink, Trash2, Unlink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { usePreview } from '@/components/preview/preview-context'
import { FileIcon, FileThumb } from './file-visuals'
import { KIND_LABEL, formatBytes, formatDate } from '@/lib/job-utils'
import { downloadAsset } from '@/lib/download'
import type { Asset } from '@/lib/types'
import { cn } from '@/lib/utils'

/** Marks a drag of files already in the app, as opposed to files from the device. */
export const DRAG_ASSETS = 'application/x-cutone-assets'

export interface FileGridProps {
  assets: Asset[]
  view?: 'grid' | 'list'
  selectable?: boolean
  /** Select mode: a tap anywhere on a file toggles it instead of opening it. */
  selecting?: boolean
  /** Lets files be dragged onto a folder. Dragging a selected file takes the whole selection. */
  draggableFiles?: boolean
  selected?: string[]
  onSelectedChange?: (ids: string[]) => void
  onUnlink?: (asset: Asset) => void
  onDelete?: (asset: Asset) => void
  meta?: (asset: Asset) => React.ReactNode
}

function SourceBadge({ asset }: { asset: Asset }) {
  if (asset.scope === 'master') return <Badge variant="info">Master</Badge>
  if (asset.revision !== undefined) return <Badge variant="neutral" className="font-mono">Rev {asset.revision}</Badge>
  return null
}

export function FileGrid({ assets, view = 'grid', selectable, selecting, draggableFiles, selected = [], onSelectedChange, onUnlink, onDelete, meta }: FileGridProps) {
  const preview = usePreview()
  const ids = assets.map((a) => a.id)
  const activeId = preview.state ? preview.state.ids[preview.state.index] : undefined
  const toggle = (id: string, on: boolean) =>
    onSelectedChange?.(on ? [...selected, id] : selected.filter((s) => s !== id))
  // Where a shift-click range starts.
  const anchor = React.useRef<string>(undefined)
  const range = (id: string) => {
    const from = ids.indexOf(anchor.current ?? selected[selected.length - 1] ?? id)
    const to = ids.indexOf(id)
    const [a, b] = [from < 0 ? to : from, to].sort((x, y) => x - y)
    onSelectedChange?.([...new Set([...selected, ...ids.slice(a, b + 1)])])
  }
  // Shift selects a range and Cmd or Ctrl toggles one. Once anything is selected, a plain click toggles too.
  const open = (e: React.MouseEvent, id: string) => {
    if (selectable && e.shiftKey) return range(id)
    if (selectable && (selecting || e.metaKey || e.ctrlKey || selected.length > 0)) {
      anchor.current = id
      return toggle(id, !selected.includes(id))
    }
    preview.open(ids, id)
  }
  const boxProps = (id: string) => ({
    onClickCapture: (e: React.MouseEvent) => {
      if (!e.shiftKey) { anchor.current = id; return }
      e.preventDefault()
      e.stopPropagation()
      range(id)
    },
  })

  if (view === 'list') {
    const allOn = assets.length > 0 && assets.every((a) => selected.includes(a.id))
    return (
      <div className="rounded-[3px] border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              {selectable && (
                <TableHead className="w-10">
                  <Checkbox
                    checked={allOn}
                    indeterminate={!allOn && selected.length > 0}
                    onCheckedChange={(v) => onSelectedChange?.(v ? ids : [])}
                    aria-label="Select all files"
                  />
                </TableHead>
              )}
              <TableHead>Name</TableHead>
              <TableHead className="hidden sm:table-cell">Type</TableHead>
              <TableHead className="hidden md:table-cell">Details</TableHead>
              <TableHead className="hidden md:table-cell">Size</TableHead>
              <TableHead className="hidden lg:table-cell">Added</TableHead>
              <TableHead className="w-20 text-right"><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {assets.map((a) => (
              <TableRow key={a.id} draggable={draggableFiles}
                onDragStart={draggableFiles ? (e) => e.dataTransfer.setData(DRAG_ASSETS, JSON.stringify(selected.includes(a.id) ? selected : [a.id])) : undefined} data-state={selected.includes(a.id) || activeId === a.id ? 'selected' : undefined}>
                {selectable && (
                  <TableCell {...boxProps(a.id)}>
                    <Checkbox
                      checked={selected.includes(a.id)}
                      onCheckedChange={(v) => toggle(a.id, !!v)}
                      aria-label={`Select ${a.name}`}
                    />
                  </TableCell>
                )}
                <TableCell className="max-w-0 min-w-48">
                  <button
                    type="button"
                    onClick={(e) => open(e, a.id)}
                    className="flex max-w-full items-center gap-2 rounded-[3px] text-left font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
                  >
                    <FileIcon asset={a} />
                    <span className="truncate">{a.name}</span>
                  </button>
                </TableCell>
                <TableCell className="hidden sm:table-cell">{KIND_LABEL[a.kind]}</TableCell>
                <TableCell className="hidden md:table-cell">
                  <span className="flex items-center gap-1.5">
                    <SourceBadge asset={a} />
                    {meta?.(a)}
                  </span>
                </TableCell>
                <TableCell className="hidden font-mono text-xs md:table-cell">{a.kind === 'link' ? a.linkProvider : formatBytes(a.sizeBytes)}</TableCell>
                <TableCell className="hidden text-muted-foreground lg:table-cell">{formatDate(a.uploadedAt)}</TableCell>
                <TableCell className="text-right">
                  <span className="inline-flex gap-1">
                    <Button variant="ghost" size="icon-sm" onClick={() => downloadAsset(a)} aria-label={a.kind === 'link' ? `Open ${a.name}` : `Download ${a.name}`}>
                      {a.kind === 'link' ? <ExternalLink /> : <Download />}
                    </Button>
                    {onUnlink && (
                      <Button variant="ghost" size="icon-sm" onClick={() => onUnlink(a)} aria-label={`Remove ${a.name} from job`}>
                        <Unlink />
                      </Button>
                    )}
                    {onDelete && (
                      <Button variant="ghost" size="icon-sm" onClick={() => onDelete(a)} aria-label={`Delete ${a.name}`}>
                        <Trash2 />
                      </Button>
                    )}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    )
  }

  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      {assets.map((a) => {
        const isSelected = selected.includes(a.id)
        return (
          <li
            key={a.id}
            draggable={draggableFiles}
            onDragStart={draggableFiles ? (e) => e.dataTransfer.setData(DRAG_ASSETS, JSON.stringify(selected.includes(a.id) ? selected : [a.id])) : undefined}
            className={cn(
              selectable && 'select-none',
              'group relative flex flex-col overflow-hidden rounded-[3px] border-2 bg-card transition-colors',
              isSelected || activeId === a.id ? 'border-primary' : 'border-border hover:border-muted-foreground/40'
            )}
          >
            <button
              type="button"
              onClick={(e) => open(e, a.id)}
              className="flex flex-col text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
              aria-label={selecting || (selectable && selected.length > 0) ? `Select ${a.name}` : `Preview ${a.name}`}
              aria-pressed={selecting || (selectable && selected.length > 0) ? isSelected : undefined}
            >
              <FileThumb asset={a} />
              <span className="flex min-w-0 flex-col gap-1 p-2">
                <span className="flex min-w-0 items-center gap-1.5">
                  <FileIcon asset={a} className="size-3.5 shrink-0" />
                  <span className="truncate text-[13px] font-medium">{a.name}</span>
                </span>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs whitespace-nowrap text-muted-foreground">
                  <SourceBadge asset={a} />
                  {meta?.(a)}
                  <span className="font-mono">{a.kind === 'link' ? a.linkProvider : formatBytes(a.sizeBytes)}</span>
                </span>
              </span>
            </button>
            {selectable && (
              <label {...boxProps(a.id)} className="absolute top-0 left-0 flex size-11 items-center justify-center">
                <span className="flex rounded-[3px] bg-card p-0.5"><Checkbox
                  className="max-md:size-5"
                  checked={isSelected}
                  onCheckedChange={(v) => toggle(a.id, !!v)}
                  aria-label={`Select ${a.name}`}
                /></span>
              </label>
            )}
            {onUnlink && (
              <Button
                variant="outline"
                size="icon-xs"
                className="absolute top-2 right-2 bg-card opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100"
                onClick={() => onUnlink(a)}
                aria-label={`Remove ${a.name} from job`}
              >
                <Unlink />
              </Button>
            )}
            {onDelete && (
              <Button
                variant="outline"
                size="icon-xs"
                className="absolute top-2 right-2 bg-card opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 max-md:size-8 max-md:opacity-100"
                onClick={() => onDelete(a)}
                aria-label={`Delete ${a.name}`}
              >
                <Trash2 />
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function ViewToggle({ view, onChange }: { view: 'grid' | 'list'; onChange: (v: 'grid' | 'list') => void }) {
  return (
    <div role="group" aria-label="Layout" className="inline-flex">
      {(['grid', 'list'] as const).map((v, i) => (
        <Button
          key={v}
          variant={view === v ? 'default' : 'outline'}
          size="sm"
          aria-pressed={view === v}
          onClick={() => onChange(v)}
          className={cn('h-8 capitalize', i === 0 ? 'rounded-r-none' : '-ml-0.5 rounded-l-none')}
        >
          {v}
        </Button>
      ))}
    </div>
  )
}
