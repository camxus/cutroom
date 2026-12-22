'use client'
import { AppDialog } from '@/components/app-dialog'

import * as React from 'react'
import { Archive, FolderOpen, Link2, Paperclip, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/shell/access-gate'
import { FileGrid, ViewToggle } from '@/components/files/file-grid'
import { AddLinkDialog } from '@/components/files/add-link-dialog'
import { AssetChecklist } from '@/components/files/asset-picker'
import { useStore, type Access } from '@/lib/store'
import { fileToAsset, linkToAsset } from '@/lib/uploads'
import { downloadMany } from '@/lib/download'
import type { AssetKind, Job, Workspace } from '@/lib/types'
import { DeliverableUploadDialog } from './deliverable-upload-dialog'
import { toast } from 'sonner'

type Tab = AssetKind | 'deliverables'
const TABS: { value: Tab; label: string }[] = [
  { value: 'video', label: 'Videos' },
  { value: 'audio', label: 'Audio' },
  { value: 'document', label: 'Documents' },
  { value: 'photo', label: 'Photos' },
  { value: 'link', label: 'Links' },
  { value: 'deliverables', label: 'Deliverables' },
]

export function JobBucket({ job, ws, access }: { job: Job; ws: Workspace; access: Access }) {
  const { assets, addAssets, linkAssets, unlinkAsset, actorName } = useStore()
  const [tab, setTab] = React.useState<Tab>(job.revision > 0 ? 'deliverables' : 'video')
  const [view, setView] = React.useState<'grid' | 'list'>('grid')
  const [linkOpen, setLinkOpen] = React.useState(false)
  const [pickOpen, setPickOpen] = React.useState(false)
  const [picked, setPicked] = React.useState<string[]>([])
  const [delivOpen, setDelivOpen] = React.useState(false)
  const inputRef = React.useRef<HTMLInputElement>(null)

  const canEdit = access === 'manage' || access === 'contribute'
  const linked = assets.filter((a) => job.assetIds.includes(a.id))
  const sources = linked.filter((a) => a.scope !== 'deliverable')
  const deliverables = linked.filter((a) => a.scope === 'deliverable').sort((a, b) => (b.revision ?? 0) - (a.revision ?? 0))
  const master = assets.filter((a) => a.workspaceId === ws.id && a.scope === 'master' && !job.assetIds.includes(a.id))
  const count = (t: Tab) => (t === 'deliverables' ? deliverables.length : sources.filter((a) => a.kind === t).length)
  const list = tab === 'deliverables' ? deliverables : sources.filter((a) => a.kind === tab)

  function attachFiles(files: File[]) {
    if (!files.length) return
    const created = files.map((f) => fileToAsset(f, { workspaceId: ws.id, scope: 'job', jobId: job.id, uploadedBy: actorName }))
    addAssets(created)
    linkAssets(job.id, created.map((a) => a.id))
    toast.success(`Uploaded ${files.length} file${files.length === 1 ? '' : 's'}`)
    const kinds = new Set(created.map((c) => c.kind))
    if (kinds.size === 1) setTab([...kinds][0])
  }

  return (
    <section aria-labelledby="bucket-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="bucket-heading" className="text-sm font-semibold">Job bucket</h2>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <ViewToggle view={view} onChange={setView} />
          {tab === 'deliverables' ? (
            <>
              {deliverables.length > 0 && (
                <Button variant="outline" size="sm" onClick={() => downloadMany(deliverables)}>Download all</Button>
              )}
              {access === 'manage' && (
                <Button size="sm" onClick={() => setDelivOpen(true)}>
                  <Upload aria-hidden="true" />
                  Upload deliverables
                </Button>
              )}
            </>
          ) : (
            canEdit && (
              <>
                <Button variant="outline" size="sm" onClick={() => { setPicked([]); setPickOpen(true) }}>
                  <Archive aria-hidden="true" />
                  From Master Bucket
                </Button>
                <Button variant="outline" size="sm" onClick={() => setLinkOpen(true)}>
                  <Link2 aria-hidden="true" />
                  Paste links
                </Button>
                <Button size="sm" onClick={() => inputRef.current?.click()}>
                  <Paperclip aria-hidden="true" />
                  Upload
                </Button>
                <input
                  ref={inputRef}
                  type="file"
                  multiple
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(e) => {
                    attachFiles(Array.from(e.target.files ?? []))
                    e.target.value = ''
                  }}
                />
              </>
            )
          )}
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList variant="line" className="w-full justify-start overflow-x-auto border-b">
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value} className="flex-none">
              {t.label}
              <span className="ml-1 rounded-[3px] bg-secondary px-1.5 font-mono text-[11px] text-muted-foreground">{count(t.value)}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {list.length === 0 ? (
        <div
          className="rounded-[3px] border border-dashed bg-card"
          onDragOver={(e) => canEdit && tab !== 'deliverables' && e.preventDefault()}
          onDrop={(e) => {
            if (!canEdit || tab === 'deliverables') return
            e.preventDefault()
            e.stopPropagation()
            attachFiles(Array.from(e.dataTransfer.files))
          }}
        >
          <EmptyState
            icon={FolderOpen}
            title={tab === 'deliverables' ? 'No deliverables yet' : `No ${TABS.find((t) => t.value === tab)?.label.toLowerCase()} yet`}
            description={
              tab === 'deliverables'
                ? access === 'manage'
                  ? 'Upload deliverables and tag them with a revision to send them for review.'
                  : 'The studio will post deliverables here for review.'
                : canEdit
                  ? 'Upload files, paste links or link assets from the Master Bucket.'
                  : 'Nothing has been added here.'
            }
          />
        </div>
      ) : (
        <FileGrid
          assets={list}
          view={view}
          onUnlink={canEdit && tab !== 'deliverables' ? (a) => { unlinkAsset(job.id, a.id); toast.message(`Removed ${a.name}`) } : undefined}
        />
      )}

      <AddLinkDialog
        open={linkOpen}
        onOpenChange={setLinkOpen}
        onAdd={(links) => {
          const created = links.map((l) => linkToAsset(l.url, l.name, { workspaceId: ws.id, scope: 'job', jobId: job.id, uploadedBy: actorName }))
          addAssets(created)
          linkAssets(job.id, created.map((a) => a.id))
          setTab('link')
          toast.success(`Added ${links.length} link${links.length === 1 ? '' : 's'}`)
        }}
      />

      <AppDialog open={pickOpen} onOpenChange={setPickOpen} className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Link from Master Bucket</DialogTitle>
            <DialogDescription>Linked assets aren&apos;t copied. Updates to the master file show up everywhere.</DialogDescription>
          </DialogHeader>
          {master.length === 0 ? (
            <p className="text-sm text-muted-foreground">Every master asset is already linked to this job.</p>
          ) : (
            <AssetChecklist assets={master} selected={picked} onChange={setPicked} idPrefix="pick" />
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPickOpen(false)}>Cancel</Button>
            <Button
              disabled={picked.length === 0}
              onClick={() => {
                linkAssets(job.id, picked)
                toast.success(`Linked ${picked.length} asset${picked.length === 1 ? '' : 's'}`)
                setPickOpen(false)
              }}
            >
              Link {picked.length || ''} asset{picked.length === 1 ? '' : 's'}
            </Button>
          </DialogFooter>
        </AppDialog>

      {access === 'manage' && <DeliverableUploadDialog job={job} ws={ws} open={delivOpen} onOpenChange={setDelivOpen} />}
    </section>
  )
}
