'use client'

import * as React from 'react'
import { Archive, Link2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { EmptyState } from '@/components/shell/access-gate'
import { FileGrid, ViewToggle } from '@/components/files/file-grid'
import { AddLinkDialog } from '@/components/files/add-link-dialog'
import { useJobs } from '@/hooks/api/use-jobs'
import { useAssetActions, useAssets } from '@/hooks/api/use-assets'
import type { Workspace } from '@/lib/types'
import { toast } from 'sonner'

const CATEGORIES = ['Logos', 'Intros & outros', 'Music', 'Brand guides', 'Other']

export function MasterBucket({ ws }: { ws: Workspace }) {
  const { jobs } = useJobs()
  const { assets } = useAssets()
  const { addAssets } = useAssetActions()
  const [view, setView] = React.useState<'grid' | 'list'>('grid')
  const [category, setCategory] = React.useState('all')
  const [linkOpen, setLinkOpen] = React.useState(false)
  const inputRef = React.useRef<HTMLInputElement>(null)

  const master = assets.filter((a) => a.workspaceId === ws.id && a.scope === 'master')
  const list = category === 'all' ? master : master.filter((a) => (a.category ?? 'Other') === category)
  const usage = (id: string) => jobs.filter((j) => j.assetIds.includes(id)).length
  const items: Record<string, string> = { all: 'All categories', ...Object.fromEntries(CATEGORIES.map((c) => [c, c])) }
  const uploadCategory = category === 'all' ? 'Other' : category

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-col">
          <h2 className="text-base font-semibold">Master Bucket</h2>
          <p className="text-sm text-muted-foreground">Shared assets linked into jobs without copying. Invited clients can see and upload here.</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Select value={category} onValueChange={(v) => setCategory(String(v ?? 'all'))} items={items}>
            <SelectTrigger className="h-8 w-44" aria-label="Filter by category">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(items).map(([v, l]) => (
                <SelectItem key={v} value={v}>{l}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ViewToggle view={view} onChange={setView} />
          <Button variant="outline" onClick={() => setLinkOpen(true)}>
            <Link2 aria-hidden="true" />
            Add link
          </Button>
          <Button onClick={() => inputRef.current?.click()}>
            <Upload aria-hidden="true" />
            Upload
          </Button>
          <input
            ref={inputRef}
            type="file"
            multiple
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={async (e) => {
              const files = Array.from(e.target.files ?? [])
              if (!files.length) return
              e.target.value = ''
              if (await addAssets(files.map((file) => ({ file, workspaceId: ws.id, scope: 'master' as const, category: uploadCategory })))) toast.success(`Added ${files.length} file${files.length === 1 ? '' : 's'} to ${uploadCategory}`)
            }}
          />
        </div>
      </div>

      {list.length === 0 ? (
        <div className="rounded-[3px] border bg-card">
          <EmptyState
            icon={Archive}
            title={master.length ? 'Nothing in this category' : 'The Master Bucket is empty'}
            description="Upload logos, intros, music beds and brand guides once, then link them into any job."
          />
        </div>
      ) : (
        <FileGrid
          assets={list}
          view={view}
          meta={(a) => (
            <>
              {a.category && <span>{a.category}</span>}
              <span>in {usage(a.id)} job{usage(a.id) === 1 ? '' : 's'}</span>
            </>
          )}
        />
      )}

      <AddLinkDialog
        open={linkOpen}
        onOpenChange={setLinkOpen}
        onAdd={async (links) => {
          if (await addAssets(links.map((link) => ({ link, workspaceId: ws.id, scope: 'master' as const, category: uploadCategory })))) toast.success(`Added ${links.length} link${links.length === 1 ? '' : 's'}`)
        }}
      />
    </div>
  )
}
