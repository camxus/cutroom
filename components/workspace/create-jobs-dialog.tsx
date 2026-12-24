'use client'
import { useCreateRecurrence } from '@/hooks/api/use-recurrences'
import { AppDialog } from '@/components/app-dialog'
import { useDialog } from '@/hooks/use-dialog'

import * as React from 'react'
import { withinLimit } from '@/lib/upload-limit'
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
import { typesOf } from '@/lib/estimates'
import { cells } from '@/lib/paste'
import { useAssetActions, useAssets } from '@/hooks/api/use-assets'
import { useJobActions } from '@/hooks/api/use-jobs'
import { useAccess, useRole } from '@/hooks/api/use-access'
import type { JobDraft } from '@/hooks/api/use-jobs'
import { PRIORITY_LABEL, uid } from '@/lib/job-utils'
import type { Priority, Workspace } from '@/lib/types'
import { toast } from 'sonner'

const REPEATS = { none: 'Does not repeat', week: 'Weekly', '2weeks': 'Every 2 weeks', month: 'Monthly' }

interface Row extends JobDraft {
  repeat: keyof typeof REPEATS
  rowId: string
  files: File[]
}

const blankRow = (): Row => ({ rowId: uid('row'), title: '', description: '', dueDate: '', priority: 'medium', type: 'short', assetIds: [], files: [], repeat: 'none' })

export function CreateJobsDialog({ ws, open, onOpenChange, defaultProjectId }: { ws: Workspace; open: boolean; onOpenChange: (o: boolean) => void; defaultProjectId?: string }) {
  const { assets } = useAssets()
  const { createJobs } = useJobActions()
  const { addAssets } = useAssetActions()
  const createRecurrence = useCreateRecurrence()
  const { accessFor, accessForProject } = useAccess()
  const dialog = useDialog()
  const { projects } = useProjects(ws.id)
  const [picked, setProjectId] = React.useState(generalId(ws.id))
  // Clients only get the projects they are invited to.
  const options = projects.filter((p) => ['manage', 'contribute'].includes(accessForProject(ws, p.id)))
  const projectId = options.some((p) => p.id === picked) ? picked : (options[0]?.id ?? picked)
  const [rows, setRows] = React.useState<Row[]>([blankRow()])
  const types = typesOf(projects.find((p) => p.id === projectId))
  const typeNames = Object.fromEntries(types.map((t) => [t.id, t.name]))
  const typeId = (r: Row) => (r.type && typeNames[r.type] ? r.type : types[0].id)

  /** Spreadsheet cells pasted into a title: title, description, job type, delivered by. One job per row. */
  function paste(e: React.ClipboardEvent, at: number) {
    const grid = cells(e.clipboardData.getData('text'))
    if (!grid) return
    e.preventDefault()
    if (/^title$/i.test(grid[0][0] ?? '')) grid.shift()
    let skipped = 0
    setRows((current) => {
      skipped = 0
      const next = [...current]
      grid.slice(0, 200 - at).forEach(([title = '', description = '', type = '', date = ''], n) => {
        const row = { ...(next[at + n] ?? blankRow()) }
        row.title = title.slice(0, 300)
        if (description) row.description = description
        const match = types.find((t) => t.name.toLowerCase() === type.toLowerCase())
        if (match) row.type = match.id
        // A date without a time is read as local, not UTC.
        const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T12:00:00` : date)
        if (date && !Number.isNaN(d.getTime())) row.dueDate = d.toLocaleDateString('en-CA')
        if ((type && !match) || (date && Number.isNaN(d.getTime()))) skipped += 1
        next[at + n] = row
      })
      return next
    })
    setTimeout(() => skipped && toast.message(`${skipped} row${skipped === 1 ? ' has' : 's have'} a job type or date that was not recognised. Please check.`))
  }
  const [touched, setTouched] = React.useState(false)
  const master = assets.filter((a) => a.workspaceId === ws.id && a.scope === 'master')
  const role = accessFor(ws) === 'manage' ? 'manager' : 'client'
  const noun = role === 'manager' ? 'job' : 'job request'
  const firstInvalid = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    if (open) {
      setRows([blankRow()])
      setTouched(false)
      // Opened from a project page: start on that project.
      if (defaultProjectId) setProjectId(defaultProjectId)
    }
  }, [open, defaultProjectId])

  const update = (rowId: string, patch: Partial<Row>) =>
    setRows((r) => r.map((x) => (x.rowId === rowId ? { ...x, ...patch } : x)))

  // A repeating job needs its first delivery date, today or later.
  const today = new Date().toLocaleDateString('en-CA')
  const badDate = (r: Row) => role === 'manager' && r.repeat !== 'none' && (!r.dueDate || r.dueDate < today)
  const invalid = rows.filter((r) => !r.title.trim() || badDate(r))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (invalid.length) {
      requestAnimationFrame(() => document.getElementById(`${invalid[0].title.trim() ? 'date' : 'title'}-${invalid[0].rowId}`)?.focus())
      return
    }
    onOpenChange(false)
    const draft = (r: Row): JobDraft => ({ title: r.title, description: r.description, dueDate: r.dueDate, priority: r.priority, type: typeId(r), assetIds: r.assetIds, projectId })
    const once = rows.filter((r) => role !== 'manager' || r.repeat === 'none')
    const made: { key: string; id: string; files: File[] }[] = []
    if (once.length) {
      const created = await createJobs(ws.id, once.map(draft))
      created?.forEach((job, i) => made.push({ ...job, files: once[i].files }))
    }
    for (const r of rows) {
      if (role !== 'manager' || r.repeat === 'none') continue
      const first = await createRecurrence(ws.id, projectId, draft(r), r.repeat)
      if (first) made.push({ ...first, files: r.files })
    }
    if (!made.length) return
    toast.success(`Created ${made.length} ${noun}${made.length === 1 ? '' : 's'}`, {
      description: made.map((j) => j.key).join(', '),
    })
    // New uploads go on the first job; files linked from the Master Bucket repeat with every job.
    const files = made.flatMap((job) => job.files.map((file) => ({ file, workspaceId: ws.id, scope: 'job' as const, jobId: job.id })))
    if (files.length) await addAssets(files)
  }

  return (
    <AppDialog open={open} onOpenChange={onOpenChange} className="flex max-h-[90dvh] flex-col sm:max-w-5xl">
        <form onSubmit={submit} className="flex min-h-0 flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{role === 'manager' ? 'Create jobs' : 'Request jobs'}</DialogTitle>
            <DialogDescription>
              Each row becomes one {noun} in {ws.client}. Paste spreadsheet cells (title, description, job type, delivered by) into a title to fill rows.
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
            <table className="w-full min-w-[1180px] border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-secondary">
                <tr className="text-left text-xs font-semibold text-muted-foreground">
                  <th scope="col" className="w-8 px-2 py-2 text-center">#</th>
                  <th scope="col" className="px-2 py-2">Title <span className="text-destructive">*</span></th>
                  <th scope="col" className="px-2 py-2">Description</th>
                  <th scope="col" className="w-44 px-2 py-2">Job type</th>
                  <th scope="col" className="w-40 px-2 py-2">Delivered by</th>
                  {role === 'manager' && <th scope="col" className="w-40 px-2 py-2">Repeats</th>}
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
                          onPaste={(e) => paste(e, i)}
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
                        <Choice label={`Job type, row ${i + 1}`} value={typeId(row)} items={typeNames} className="w-full" onChange={(v) => update(row.rowId, { type: v })} />
                      </td>
                      <td className="px-2 py-1.5">
                        <Input
                          id={`date-${row.rowId}`}
                          type="date"
                          value={row.dueDate}
                          onChange={(e) => update(row.rowId, { dueDate: e.target.value })}
                          aria-label={`Delivered by, row ${i + 1}`}
                          aria-invalid={touched && badDate(row)}
                        />
                        {touched && badDate(row) && <p className="mt-1 text-xs text-destructive">Pick today or later to repeat</p>}
                      </td>
                      {role === 'manager' && (
                        <td className="px-2 py-1.5">
                          <Select value={row.repeat} onValueChange={(v) => v && update(row.rowId, { repeat: v as Row['repeat'] })} items={REPEATS}>
                            <SelectTrigger className="h-8 w-full" aria-label={`Repeats, row ${i + 1}`}><SelectValue /></SelectTrigger>
                            <SelectContent>{Object.entries(REPEATS).map(([v, label]) => <SelectItem key={v} value={v}>{label}</SelectItem>)}</SelectContent>
                          </Select>
                        </td>
                      )}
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
                              <Input type="file" multiple onChange={(e) => { const picked = withinLimit(Array.from(e.target.files ?? [])); update(row.rowId, { files: [...row.files, ...picked] }); e.target.value = '' }} />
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
