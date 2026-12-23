'use client'
import { AppDialog } from '@/components/app-dialog'

import * as React from 'react'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { useJobActions, useJobs } from '@/hooks/api/use-jobs'
import { toast } from 'sonner'

export function DuplicateDialog({
  jobIds,
  onClose,
  onDone,
}: {
  jobIds: string[] | null
  onClose: () => void
  onDone?: () => void
}) {
  const { jobs } = useJobs()
  const { duplicateJobs } = useJobActions()
  const [include, setInclude] = React.useState(true)
  const sources = jobs.filter((j) => jobIds?.includes(j.id))
  const n = sources.length

  return (
    <AppDialog open={jobIds !== null} onOpenChange={(o) => !o && onClose()} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Duplicate {n === 1 ? sources[0]?.key : `${n} jobs`}</DialogTitle>
          <DialogDescription>
            Copies keep title, description, delivered-by date and priority. Status resets to To Do and the revision count to 0.
          </DialogDescription>
        </DialogHeader>
        {n > 1 && (
          <ul className="max-h-40 overflow-y-auto rounded-[3px] border text-sm">
            {sources.map((j) => (
              <li key={j.id} className="flex gap-2 border-b px-3 py-1.5 last:border-b-0">
                <span className="font-mono text-xs text-muted-foreground">{j.key}</span>
                <span className="truncate">{j.title}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-start gap-2">
          <Checkbox id="dup-assets" checked={include} onCheckedChange={(v) => setInclude(!!v)} />
          <div className="flex flex-col gap-0.5">
            <Label htmlFor="dup-assets">Include asset links</Label>
            <p className="text-xs text-muted-foreground">Master Bucket and job files are linked, not copied. Deliverables are never copied.</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={async () => {
              onDone?.()
              onClose()
              const created = await duplicateJobs(jobIds ?? [], include)
              if (!created) return
              toast.success(`Duplicated ${created.length} job${created.length === 1 ? '' : 's'}`, {
                description: created.map((j) => j.key).join(', '),
              })
            }}
          >
            Duplicate
          </Button>
        </DialogFooter>
      </AppDialog>
  )
}
