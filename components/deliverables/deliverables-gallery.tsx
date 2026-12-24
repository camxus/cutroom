'use client'

import * as React from 'react'
import { withinLimit } from '@/lib/upload-limit'
import Link from 'next/link'
import { Download, GalleryHorizontalEnd, Trash2, UploadCloud } from 'lucide-react'
import { AppShell } from '@/components/shell/app-shell'
import { AccessGate, EmptyState } from '@/components/shell/access-gate'
import { Button } from '@/components/ui/button'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { toast } from 'sonner'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FileGrid, ViewToggle } from '@/components/files/file-grid'
import { useWorkspaces } from '@/hooks/api/use-workspaces'
import { useJobs } from '@/hooks/api/use-jobs'
import { useAssetActions, useAssets } from '@/hooks/api/use-assets'
import { AssignDeliverablesDialog } from './assign-deliverables-dialog'
import { STATUS_LABEL, STATUS_ORDER } from '@/lib/job-utils'
import { downloadMany } from '@/lib/download'
import type { AssetKind } from '@/lib/types'

const TYPE_ITEMS: Record<string, string> = { all: 'All types', video: 'Videos', audio: 'Audio', document: 'Documents', photo: 'Photos', link: 'Links' }

export function DeliverablesGallery({ wsId, projectId }: { wsId: string; projectId?: string }) {
  const { workspaces } = useWorkspaces()
  const { jobs } = useJobs()
  const { assets } = useAssets()
  const { deleteAssets } = useAssetActions()
  const [confirming, setConfirming] = React.useState(false)
  const [selecting, setSelecting] = React.useState(false)
  const stopSelecting = () => { setSelecting(false); setSelected([]) }
  const [dropped, setDropped] = React.useState<File[]>([])
  const [dragging, setDragging] = React.useState(false)
  const dragDepth = React.useRef(0)
  // Dragging a thumbnail already on the page also reports "Files"; it is not an upload.
  const ownDrag = React.useRef(false)
  const isFileDrag = (e: React.DragEvent) => !ownDrag.current && e.dataTransfer.types.includes('Files')
  const ws = workspaces.find((w) => w.id === wsId)
  const [jobFilter, setJobFilter] = React.useState('all')
  const [statusFilter, setStatusFilter] = React.useState('all')
  const [typeFilter, setTypeFilter] = React.useState('all')
  const [view, setView] = React.useState<'grid' | 'list'>('grid')
  const [selected, setSelected] = React.useState<string[]>([])

  const wsJobs = jobs.filter((j) => j.workspaceId === wsId && j.requestDecision !== 'declined' && (!projectId || (j.projectId ?? `${wsId}-general`) === projectId))
  const jobById = new Map(wsJobs.map((j) => [j.id, j]))
  const all = assets.filter((a) => a.workspaceId === wsId && a.scope === 'deliverable' && a.jobId && jobById.has(a.jobId))
  const list = all
    .filter((a) => jobFilter === 'all' || a.jobId === jobFilter)
    .filter((a) => statusFilter === 'all' || jobById.get(a.jobId!)?.status === statusFilter)
    .filter((a) => typeFilter === 'all' || a.kind === (typeFilter as AssetKind))
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
  const jobItems: Record<string, string> = { all: 'All jobs', ...Object.fromEntries(wsJobs.map((j) => [j.id, `${j.key} · ${j.title}`])) }
  const statusItems: Record<string, string> = { all: 'All statuses', ...STATUS_LABEL }
  const allOn = list.length > 0 && list.every((a) => selected.includes(a.id))
  const chosen = list.filter((a) => selected.includes(a.id))

  return (
    <AppShell
      crumbs={[
        { label: 'Workspaces', href: '/' },
        { label: ws?.client ?? 'Workspace', href: ws ? `/w?ws=${ws.id}` : '/' },
        { label: 'Deliverables' },
      ]}
    >
      <AccessGate ws={ws} projectId={projectId}>
        {(access) =>
          ws && (
            <div
              className="relative flex min-h-full flex-col gap-4 p-4 md:p-6"
              onDragStart={() => { ownDrag.current = true }}
              onDragEnd={() => { ownDrag.current = false }}
              onDragEnter={(e) => {
                if (!isFileDrag(e)) return
                dragDepth.current += 1
                setDragging(true)
              }}
              // Always claimed, so a dropped file never replaces the app with itself.
              onDragOver={(e) => { if (isFileDrag(e)) e.preventDefault() }}
              onDragLeave={(e) => {
                if (!isFileDrag(e)) return
                dragDepth.current = Math.max(0, dragDepth.current - 1)
                if (dragDepth.current === 0) setDragging(false)
              }}
              onDrop={(e) => {
                if (!isFileDrag(e)) return
                e.preventDefault()
                dragDepth.current = 0
                setDragging(false)
                if (access !== 'manage') return void toast.error('Only workspace managers can add deliverables')
                const files = withinLimit(Array.from(e.dataTransfer.files))
                setDropped((current) => [...current, ...files])
              }}
            >
              {dragging && (
                <div aria-hidden="true" className="pointer-events-none absolute inset-2 z-30 flex flex-col items-center justify-center gap-2 rounded-[3px] border-2 border-dashed border-primary bg-info-subtle/90">
                  <UploadCloud className="size-8 text-primary" />
                  <p className="font-semibold text-primary">{access === 'manage' ? 'Drop files to add deliverables' : 'Only workspace managers can add deliverables'}</p>
                </div>
              )}
              <AssignDeliverablesDialog
                ws={ws}
                files={dropped}
                initialProject={projectId}
                initialJob={jobFilter === 'all' ? undefined : jobFilter}
                onRemove={(i) => setDropped((f) => f.filter((_, n) => n !== i))}
                onClose={() => setDropped([])}
              />
              <div className="flex flex-col gap-1">
                <h1 className="text-xl font-semibold tracking-tight">All deliverables</h1>
                <p className="text-sm text-muted-foreground">Every delivered file across {projectId ? 'this project' : `${ws.client}'s jobs`}, tagged by revision.{access === 'manage' && ' Drop files here to add more.'}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    [jobFilter, setJobFilter, jobItems, 'Filter by job', 'w-56'],
                    [statusFilter, setStatusFilter, statusItems, 'Filter by job status', 'w-44'],
                    [typeFilter, setTypeFilter, TYPE_ITEMS, 'Filter by file type', 'w-36'],
                  ] as const
                ).map(([value, set, items, label, w]) => (
                  <Select key={label} value={value} onValueChange={(v) => { set(String(v ?? 'all')); setSelected([]) }} items={items}>
                    <SelectTrigger className={`h-8 ${w}`} aria-label={label}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(items)
                        .sort(([a], [b]) => (items === statusItems ? (a === 'all' ? -1 : b === 'all' ? 1 : STATUS_ORDER.indexOf(a as never) - STATUS_ORDER.indexOf(b as never)) : 0))
                        .map(([v, l]) => (
                          <SelectItem key={v} value={v}>{l}</SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                ))}
                <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                  <Button variant={selecting ? 'default' : 'outline'} aria-pressed={selecting} disabled={!selecting && list.length === 0} onClick={() => (selecting ? stopSelecting() : setSelecting(true))}>
                    {selecting ? 'Done' : 'Select'}
                  </Button>
                  <ViewToggle view={view} onChange={setView} />
                  <Button variant="outline" disabled={list.length === 0} onClick={() => downloadMany(list)}>
                    <Download aria-hidden="true" />
                    Download all ({list.length})
                  </Button>
                </div>
              </div>

              <AlertDialog open={confirming} onOpenChange={setConfirming}>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete {chosen.length} {chosen.length === 1 ? 'deliverable' : 'deliverables'}?</AlertDialogTitle>
                    <AlertDialogDescription>Clients will no longer see {chosen.length === 1 ? 'this file' : 'these files'}, including in revision history. This cannot be undone.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      variant="destructive"
                      onClick={() => {
                        const count = chosen.length
                        // Files stay selected if the delete fails, so it can be retried.
                        deleteAssets(chosen.map((a) => a.id)).then((ok) => {
                          if (ok === undefined) return
                          toast.success(`Deleted ${count} ${count === 1 ? 'file' : 'files'}`)
                          stopSelecting()
                        })
                        setConfirming(false)
                      }}
                    >
                      Delete
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>

              {list.length === 0 ? (
                <div className="rounded-[3px] border bg-card">
                  <EmptyState
                    icon={GalleryHorizontalEnd}
                    title={all.length ? 'No deliverables match your filters' : 'No deliverables yet'}
                    description={all.length ? 'Try a different job, status or type.' : 'Deliverables appear here once the studio submits a revision.'}
                  />
                </div>
              ) : (
                <FileGrid
                  assets={list}
                  view={view}
                  selectable
                  selecting={selecting}
                  selected={selected}
                  onSelectedChange={setSelected}
                  meta={(a) => {
                    const j = jobById.get(a.jobId!)
                    return j ? (
                      <>
                        <span className="font-mono">Rev {a.revision}</span>
                        <span>·</span>
                        {/* While selecting, a tap here must not leave the page. */}
                        {selecting || chosen.length ? <span className="truncate">{j.key}</span> : (
                          <Link href={`/job?ws=${ws.id}&job=${j.id}`} className="truncate text-primary hover:underline" onClick={(e) => e.stopPropagation()}>
                            {j.key}
                          </Link>
                        )}
                      </>
                    ) : null
                  }}
                />
              )}

              {list.length > 0 && (selecting || chosen.length > 0) && (
                <div className="sticky bottom-0 z-20 -mx-4 flex flex-wrap items-center gap-2 border-t bg-card px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] shadow-lg md:-mx-6 md:px-6">
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <Checkbox
                      className="max-md:size-5"
                      checked={allOn}
                      indeterminate={!allOn && chosen.length > 0}
                      onCheckedChange={(v) => setSelected(v ? list.map((a) => a.id) : [])}
                    />
                    {chosen.length ? `${chosen.length} selected` : 'Select all'}
                  </label>
                  <div className="ml-auto flex items-center gap-2">
                    <Button variant="ghost" className="max-md:h-11" onClick={stopSelecting}>Cancel</Button>
                    <Button variant="outline" className="max-md:size-11" aria-label="Download selected" disabled={!chosen.length} onClick={() => downloadMany(chosen)}>
                      <Download aria-hidden="true" />
                      <span className="max-md:sr-only">Download</span>
                    </Button>
                    {access === 'manage' && (
                      <Button variant="destructive" className="max-md:h-11" disabled={!chosen.length} onClick={() => setConfirming(true)}>
                        <Trash2 aria-hidden="true" />
                        Delete
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )
        }
      </AccessGate>
    </AppShell>
  )
}
