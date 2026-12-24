'use client'

import * as React from 'react'
import { withinLimit } from '@/lib/upload-limit'
import { Archive, ArrowLeft, Folder, FolderPlus, Link2, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AppDialog } from '@/components/app-dialog'
import { DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/shell/access-gate'
import { DRAG_ASSETS, FileGrid, ViewToggle } from '@/components/files/file-grid'
import { AddLinkDialog } from '@/components/files/add-link-dialog'
import { useJobs } from '@/hooks/api/use-jobs'
import { useAssetActions, useAssets, useFolders } from '@/hooks/api/use-assets'
import type { Workspace } from '@/lib/types'

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function MasterBucket({ ws, manage }: { ws: Workspace; manage: boolean }) {
  const { jobs } = useJobs()
  const { assets } = useAssets(ws.id)
  const { addAssets, deleteAssets } = useAssetActions()
  const { folders, addFolder, removeFolder, moveAssets } = useFolders(ws.id)
  const [view, setView] = React.useState<'grid' | 'list'>('grid')
  const [folder, setFolder] = React.useState<string | null>(null)
  const [selecting, setSelecting] = React.useState(false)
  const [selected, setSelected] = React.useState<string[]>([])
  const [dialog, setDialog] = React.useState<'link' | 'folder' | 'delete' | null>(null)
  const [name, setName] = React.useState('')
  const [over, setOver] = React.useState<string | null>(null)
  const inputRef = React.useRef<HTMLInputElement>(null)

  const master = assets.filter((a) => a.scope === 'master')
  const names = [...new Set([...folders, ...master.map((a) => a.category ?? 'Other')])].sort((a, b) => a.localeCompare(b))
  const list = master
    .filter((a) => folder === null || (a.category ?? 'Other') === folder)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))
  const chosen = selected.filter((id) => list.some((a) => a.id === id))
  const usage = (id: string) => jobs.filter((j) => j.assetIds.includes(id)).length
  const stopSelecting = () => { setSelecting(false); setSelected([]) }
  const open = (next: string | null) => { setFolder(next); stopSelecting() }

  /** Without a folder, each file is sorted by its type. */
  async function upload(picked: File[], into: string | null) {
    const files = withinLimit(picked)
    if (!files.length) return
    const ok = await addAssets(files.map((file) => ({ file, workspaceId: ws.id, scope: 'master' as const, category: into ?? undefined })))
    if (ok) toast.success(`Added ${plural(files.length, 'file')}${into ? ` to ${into}` : ' and sorted by type'}`)
  }
  async function move(ids: string[], into: string) {
    if ((await moveAssets(ids, into)) === undefined) return
    toast.success(`Moved ${plural(ids.length, 'file')} to ${into}`)
    stopSelecting()
  }

  // Files dropped anywhere on this tab come here; the workspace's drop-to-create-jobs is off.
  const latest = React.useRef({ upload, folder })
  latest.current = { upload, folder }
  React.useEffect(() => {
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files') && !e.dataTransfer.types.includes(DRAG_ASSETS)
    const allow = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault() }
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      void latest.current.upload(Array.from(e.dataTransfer!.files), latest.current.folder)
    }
    window.addEventListener('dragover', allow)
    window.addEventListener('drop', drop)
    return () => { window.removeEventListener('dragover', allow); window.removeEventListener('drop', drop) }
  }, [])

  const dropTarget = (into: string) => ({
    onDragOver: (e: React.DragEvent) => {
      const types = e.dataTransfer.types
      if (!types.includes('Files') && !types.includes(DRAG_ASSETS)) return
      e.preventDefault()
      setOver(into)
    },
    onDragLeave: () => setOver(null),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      setOver(null)
      const dragged = e.dataTransfer.getData(DRAG_ASSETS)
      if (!dragged) return void upload(Array.from(e.dataTransfer.files), into)
      if (manage) void move(JSON.parse(dragged) as string[], into)
    },
  })

  const moveItems = Object.fromEntries(names.filter((n) => n !== folder).map((n) => [n, n]))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-col">
          <h2 className="text-base font-semibold">Master Bucket</h2>
          <p className="text-sm text-muted-foreground">Drop files anywhere to sort them by type, or onto a folder. Invited clients can see and upload here.</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {manage && (
            <Button variant={selecting ? 'default' : 'outline'} aria-pressed={selecting} disabled={!selecting && !list.length} onClick={() => (selecting ? stopSelecting() : setSelecting(true))}>
              {selecting ? 'Done' : 'Select'}
            </Button>
          )}
          <ViewToggle view={view} onChange={setView} />
          {manage && <Button variant="outline" onClick={() => { setName(''); setDialog('folder') }}><FolderPlus aria-hidden="true" />New folder</Button>}
          <Button variant="outline" onClick={() => setDialog('link')}><Link2 aria-hidden="true" />Add link</Button>
          <Button onClick={() => inputRef.current?.click()}><Upload aria-hidden="true" />Upload</Button>
          <input ref={inputRef} type="file" multiple className="sr-only" tabIndex={-1} aria-hidden="true"
            onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ''; void upload(files, folder) }} />
        </div>
      </div>

      {folder !== null && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => open(null)}><ArrowLeft aria-hidden="true" />All files</Button>
          <span className="font-semibold">{folder}</span>
          {manage && !list.length && folders.includes(folder) && (
            <Button variant="ghost" size="sm" onClick={() => removeFolder(ws.id, folder).then((ok) => ok !== undefined && open(null))}><Trash2 aria-hidden="true" />Delete empty folder</Button>
          )}
        </div>
      )}

      {folder === null && names.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-6" aria-label="Folders">
          {names.map((n) => (
            <li key={n}>
              <button type="button" onClick={() => open(n)} {...dropTarget(n)}
                className={`flex min-h-11 w-full items-center gap-2 rounded-[3px] border bg-card px-3 py-2 text-left text-sm hover:bg-muted ${over === n ? 'border-primary bg-info-subtle' : ''}`}>
                <Folder className="size-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate font-medium">{n}</span>
                <span className="text-xs text-muted-foreground">{master.filter((a) => (a.category ?? 'Other') === n).length}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {list.length === 0 ? (
        <div className="rounded-[3px] border bg-card">
          <EmptyState icon={Archive} title={folder ? 'This folder is empty' : 'The Master Bucket is empty'} description="Upload logos, intros, music beds and brand guides once, then link them into any job." />
        </div>
      ) : (
        <FileGrid
          assets={list}
          view={view}
          selectable={manage}
          selecting={selecting}
          draggableFiles={manage}
          selected={chosen}
          onSelectedChange={setSelected}
          meta={(a) => (
            <>
              {a.category && <span>{a.category}</span>}
              <span>in {plural(usage(a.id), 'job')}</span>
            </>
          )}
        />
      )}

      {manage && (selecting || chosen.length > 0) && (
        <div className="sticky bottom-0 z-20 -mx-4 flex flex-wrap items-center gap-2 border-t bg-card px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] shadow-lg md:-mx-6 md:px-6">
          <span className="text-sm">{chosen.length} selected</span>
          <Button variant="ghost" size="sm" onClick={() => setSelected(chosen.length === list.length ? [] : list.map((a) => a.id))}>{chosen.length === list.length ? 'Select none' : 'Select all'}</Button>
          <div className="ml-auto flex items-center gap-2">
            {Object.keys(moveItems).length > 0 && (
              <Select value={null} items={moveItems} onValueChange={(v) => v && move(chosen, String(v))} disabled={!chosen.length}>
                <SelectTrigger className="h-9 w-36 max-md:h-11" aria-label="Move to folder"><SelectValue placeholder="Move to…" /></SelectTrigger>
                <SelectContent>{Object.keys(moveItems).map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}</SelectContent>
              </Select>
            )}
            <Button variant="destructive" className="max-md:h-11" disabled={!chosen.length} onClick={() => setDialog('delete')}><Trash2 aria-hidden="true" />Delete</Button>
          </div>
        </div>
      )}

      <AppDialog open={dialog === 'folder' || dialog === 'delete'} onOpenChange={(o) => !o && setDialog(null)} className="max-w-sm">
        {dialog === 'delete' ? (
          <div className="flex flex-col gap-3">
            <DialogTitle>Delete {plural(chosen.length, 'file')}?</DialogTitle>
            <p className="text-sm text-muted-foreground">They are removed from every job they are linked to. This cannot be undone.</p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setDialog(null)}>Cancel</Button>
              <Button variant="destructive" onClick={async () => {
                const count = chosen.length
                setDialog(null)
                if ((await deleteAssets(chosen)) === undefined) return
                toast.success(`Deleted ${plural(count, 'file')}`)
                stopSelecting()
              }}>Delete</Button>
            </div>
          </div>
        ) : (
          <form className="flex flex-col gap-3" onSubmit={async (e) => {
            e.preventDefault()
            const value = name.trim()
            if (!value) return
            if (names.some((n) => n.toLowerCase() === value.toLowerCase())) return void toast.error('That folder already exists')
            setDialog(null)
            await addFolder(ws.id, value)
          }}>
            <DialogTitle>New folder</DialogTitle>
            <Input autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} aria-label="Folder name" placeholder="Folder name" />
            <Button type="submit" className="self-end" disabled={!name.trim()}>Create</Button>
          </form>
        )}
      </AppDialog>

      <AddLinkDialog
        open={dialog === 'link'}
        onOpenChange={(o) => setDialog(o ? 'link' : null)}
        onAdd={async (links) => {
          if (await addAssets(links.map((link) => ({ link, workspaceId: ws.id, scope: 'master' as const, category: folder ?? undefined })))) toast.success(`Added ${plural(links.length, 'link')}`)
        }}
      />
    </div>
  )
}
