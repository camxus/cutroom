'use client'
import { AppDialog } from '@/components/app-dialog'
import { useDialog } from '@/hooks/use-dialog'

import * as React from 'react'
import { Copy, Paperclip, Plus, Trash2 } from 'lucide-react'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AssetChecklist } from '@/components/files/asset-picker'
import { generalId, useProjects } from '@/hooks/api/use-projects'
import { Choice } from '@/components/job/job-controls'
import { JOB_TYPES } from '@/lib/estimates'
import { useAssetActions, useAssets } from '@/hooks/api/use-assets'
import { useJobActions } from '@/hooks/api/use-jobs'
import { useAccess, useRole } from '@/hooks/api/use-access'
import type { JobDraft } from '@/hooks/api/use-jobs'
import { PRIORITY_LABEL, uid } from '@/lib/job-utils'
import type { Priority, Workspace } from '@/lib/types'
import { toast } from 'sonner'

interface Row extends JobDraft {
  rowId: string
  files: File[]
}

const blankRow = (): Row => ({ rowId: uid('row'), title: '', description: '', dueDate: '', priority: 'medium', type: 'short', assetIds: [], files: [] })

export function CreateJobsDialog({ ws, open, onOpenChange }: { ws: Workspace; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { assets } = useAssets()
  const { createJobs } = useJobActions()
  const { addAssets } = useAssetActions()
  const { accessFor, accessForProject } = useAccess()
  const dialog = useDialog()
  const { projects } = useProjects(ws.id)
  const [picked, setProjectId] = React.useState(generalId(ws.id))
  // Clients only get the projects they are invited to.
  const options = projects.filter((p) => ['manage', 'contribute'].includes(accessForProject(ws, p.id)))
  const projectId = options.some((p) => p.id === picked) ? picked : (options[0]?.id ?? picked)
  const [rows, setRows] = React.useState<Row[]>([blankRow()])
  const [touched, setTouched] = React.useState(false)
  const master = assets.filter((a) => a.workspaceId === ws.id && a.scope === 'master')
  const role = accessFor(ws) === 'manage' ? 'manager' : 'client'
  const noun = role === 'manager' ? 'job' : 'job request'
  const firstInvalid = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    if (open) {
      setRows([blankRow()])
      setTouched(false)
    }
  }, [open])

  const update = (rowId: string, patch: Partial<Row>) =>
    setRows((r) => r.map((x) => (x.rowId === rowId ? { ...x, ...patch } : x)))

  const invalid = rows.filter((r) => !r.title.trim())

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (invalid.length) {
      requestAnimationFrame(() => document.getElementById(`title-${invalid[0].rowId}`)?.focus())
      return
    }
    onOpenChange(false)
    const created = await createJobs(ws.id, rows.map((r) => ({ title: r.title, description: r.description, dueDate: r.dueDate, priority: r.priority, type: r.type, assetIds: r.assetIds, projectId })))
    if (!created) return
    toast.success(`Created ${created.length} ${noun}${created.length === 1 ? '' : 's'}`, {
      description: created.map((j) => j.key).join(', '),
    })
    const files = created.flatMap((job, i) => rows[i].files.map((file) => ({ file, workspaceId: ws.id, scope: 'job' as const, jobId: job.id })))
    if (files.length) await addAssets(files)
  }

  return (
    <AppDialog open={open} onOpenChange={onOpenChange} className="flex max-h-[90dvh] flex-col sm:max-w-5xl">
        <form onSubmit={submit} className="flex min-h-0 flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{role === 'manager' ? 'Create jobs' : 'Request jobs'}</DialogTitle>
            <DialogDescription>
              Add as many rows as you need. Each row becomes one {noun} in {ws.client}.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center gap-2 text-sm font-medium">
            Project
            <Select value={projectId} onValueChange={(v) => v && setProjectId(String(v))} items={Object.fromEntries(options.map((p) => [p.id, p.name]))}>
              <SelectTrigger className="h-8 w-56" aria-label="Project"><SelectValue /></SelectTrigger>
              <SelectContent>{options.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>

          <div className="min-h-0 flex-1 overflow-auto rounded-[3px] border">
            <table className="w-full min-w-[1020px] border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-secondary">
                <tr className="text-left text-xs font-semibold text-muted-foreground">
                  <th scope="col" className="w-8 px-2 py-2 text-center">#</th>
                  <th scope="col" className="px-2 py-2">Title <span className="text-destructive">*</span></th>
                  <th scope="col" className="px-2 py-2">Description</th>
                  <th scope="col" className="w-44 px-2 py-2">Job type</th>
                  <th scope="col" className="w-40 px-2 py-2">Due date</th>
                  <th scope="col" className="w-32 px-2 py-2">Priority</th>
                  <th scope="col" className="w-32 px-2 py-2">Assets</th>
                  <th scope="col" className="w-20 px-2 py-2"><span className="sr-only">Row actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => {
                  const err = touched && !row.title.trim()
                  return (
                    <tr key={row.rowId} className="border-t align-top">
                      <td className="px-2 py-2 text-center font-mono text-xs text-muted-foreground">{i + 1}</td>
                      <td className="px-2 py-1.5">
                        <Input
                          id={`title-${row.rowId}`}
                          ref={i === 0 ? firstInvalid : undefined}
                          value={row.title}
                          onChange={(e) => update(row.rowId, { title: e.target.value })}
                          placeholder="e.g. 15s Instagram cutdown"
                          aria-label={`Title, row ${i + 1}`}
                          aria-invalid={err}
                          autoFocus={i === rows.length - 1 && rows.length > 1}
                        />
                        {err && <p className="mt-1 text-xs text-destructive">Title is required</p>}
                      </td>
                      <td className="px-2 py-1.5">
                        <Button type="button" variant="outline" className="w-48 justify-start font-normal" aria-label={`Description, row ${i + 1}`} onClick={() => dialog.show({ title: `Description, row ${i + 1}`, content: DescriptionForm, contentProps: { initial: row.description, onChange: (v: string) => update(row.rowId, { description: v }) } })}>
                            <span className="truncate">{row.description || 'Brief, aspect ratio, notes'}</span>
                          </Button>
                      </td>
                      <td className="px-2 py-1.5">
                        <Choice label={`Job type, row ${i + 1}`} value={row.type ?? 'other'} items={JOB_TYPES} className="w-full" onChange={(v) => update(row.rowId, { type: v })} />
                      </td>
                      <td className="px-2 py-1.5">
                        <Input
                          type="date"
                          value={row.dueDate}
                          onChange={(e) => update(row.rowId, { dueDate: e.target.value })}
                          aria-label={`Due date, row ${i + 1}`}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <Select
                          value={row.priority}
                          onValueChange={(v) => v && update(row.rowId, { priority: v as Priority })}
                          items={PRIORITY_LABEL}
                        >
                          <SelectTrigger className="h-8 w-full" aria-label={`Priority, row ${i + 1}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => (
                              <SelectItem key={p} value={p}>{PRIORITY_LABEL[p]}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="px-2 py-1.5">
                        <Popover>
                          <PopoverTrigger
                            render={
                              <Button type="button" variant="outline" className="w-full justify-start" aria-label={`Assets, row ${i + 1}: ${row.assetIds.length} selected`} />
                            }
                          >
                            <Paperclip aria-hidden="true" />
                            {row.assetIds.length + row.files.length ? `${row.assetIds.length + row.files.length} added` : 'Add'}
                          </PopoverTrigger>
                          <PopoverContent align="end" className="max-h-[70dvh] overflow-y-auto w-[min(36rem,92vw)]">
                            <label className="flex flex-col gap-1 text-sm font-medium">
                              Add new asset to this request
                              <span className="text-xs font-normal text-muted-foreground">Saved to this job only, not the Master Bucket.</span>
                              <Input type="file" multiple onChange={(e) => { const picked = Array.from(e.target.files ?? []); update(row.rowId, { files: [...row.files, ...picked] }); e.target.value = '' }} />
                            </label>
                            {row.files.map((f, n) => (
                              <Button key={`${f.name}-${n}`} type="button" size="sm" variant="outline" className="justify-between" aria-label={`Remove ${f.name}`} onClick={() => update(row.rowId, { files: row.files.filter((_, x) => x !== n) })}>
                                <span className="truncate">{f.name}</span> ✕
                              </Button>
                            ))}
                            <p className="text-sm font-medium">Link from Master Bucket</p>
                            {master.length === 0 ? (
                              <p className="text-sm text-muted-foreground">The Master Bucket is empty.</p>
                            ) : (
                              <AssetChecklist
                                assets={master}
                                selected={row.assetIds}
                                onChange={(ids) => update(row.rowId, { assetIds: ids })}
                                idPrefix={row.rowId}
                              />
                            )}
                          </PopoverContent>
                        </Popover>
                      </td>
                      <td className="sticky right-0 bg-card px-2 py-1.5">
                        <div className="flex gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Duplicate row ${i + 1}`}
                            onClick={() =>
                              setRows((r) => {
                                const copy = [...r]
                                copy.splice(i + 1, 0, { ...row, rowId: uid('row'), assetIds: [...row.assetIds], files: [...row.files] })
                                return copy
                              })
                            }
                          >
                            <Copy />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Delete row ${i + 1}`}
                            disabled={rows.length === 1}
                            onClick={() => setRows((r) => r.filter((x) => x.rowId !== row.rowId))}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div>
            <Button type="button" variant="outline" onClick={() => setRows((r) => [...r, blankRow()])}>
              <Plus aria-hidden="true" />
              Add row
            </Button>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit">
              Create {rows.length} {noun}
              {rows.length === 1 ? '' : 's'}
            </Button>
          </DialogFooter>
        </form>
      </AppDialog>
  )
}

function DescriptionForm({ initial, onChange }: { initial: string; onChange: (v: string) => void }) {
  const [value, setValue] = React.useState(initial)
  const { hide } = useDialog()
  return (
    <div className="flex flex-col gap-3 p-px">
      <Textarea autoFocus rows={8} aria-label="Description" value={value} onChange={(e) => { setValue(e.target.value); onChange(e.target.value) }} />
      <Button type="button" onClick={() => hide()}>Done</Button>
    </div>
  )
}
