'use client'
import * as React from 'react'
import { toast } from 'sonner'
import { Choice } from '@/components/job/job-controls'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { JobTypesTable } from '@/components/workspace/job-types-table'
import { typesOf } from '@/lib/estimates'
import { CURRENCIES } from '@/lib/invoice'
import type { Project } from '@/lib/types'

const pick = (p: Project) => ({
  currency: p.currency ?? 'CAD', downpayment: p.downpayment, expressType: p.expressType ?? ('percent' as const),
  expressValue: p.expressValue ?? 0, downpaymentPaid: p.downpaymentPaid, paid: p.paid,
  jobTypes: typesOf(p),
})

/** Every project setting is a draft until the one Save button is pressed. */
export function ProjectSettings({ project, onSave }: { project: Project; onSave: (p: Project) => void }) {
  const [edits, setEdits] = React.useState<Partial<ReturnType<typeof pick>>>({})
  const v = { ...pick(project), ...edits }
  const set = (next: typeof edits) => setEdits((e) => ({ ...e, ...next }))
  const dirty = Object.keys(edits).length > 0
  const card = 'flex flex-col gap-2 rounded-[3px] border bg-card p-4'
  const number = (value: string) => Math.max(0, Number(value))
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); onSave({ ...project, ...edits }); setEdits({}); toast.success('Project settings saved') }}>
      <div className={`${card} flex-row flex-wrap items-end gap-4 text-sm`}>
        <div className="flex w-full flex-col items-start gap-1">Currency
          <Choice label="Currency" value={v.currency} items={CURRENCIES} className="w-36" onChange={(currency) => set({ currency })} />
          <span className="text-xs text-muted-foreground">Used for totals and invoices. Changing it does not convert amounts.</span>
        </div>
        <label className="flex flex-col gap-1">Downpayment ({v.currency})
          <Input type="number" min={0} className="w-36" value={v.downpayment} onChange={(e) => set({ downpayment: number(e.target.value) })} />
        </label>
        <div className="flex flex-col gap-1">Express surcharge per job
          <span className="flex gap-1">
            <Input type="number" min={0} className="w-28" aria-label="Express surcharge per job" value={v.expressValue} onChange={(e) => set({ expressValue: number(e.target.value) })} />
            <Choice label="Surcharge type" value={v.expressType} items={{ percent: '%', flat: v.currency }} className="w-20" onChange={(t) => set({ expressType: t as 'percent' | 'flat' })} />
          </span>
        </div>
        <label className="flex h-8 items-center gap-2"><Switch checked={v.downpaymentPaid} disabled={v.paid || !v.downpayment} onCheckedChange={(downpaymentPaid) => set({ downpaymentPaid })} />Downpayment received</label>
        <label className="flex h-8 items-center gap-2"><Switch checked={v.paid} onCheckedChange={(paid) => set({ paid })} />Paid in full</label>
      </div>
      <section className={card}>
        <h2 className="font-semibold">Job types</h2>
        <p className="text-sm text-muted-foreground">Finished jobs are charged the price of their type. Paste cells from a spreadsheet into any field to fill the table.</p>
        <JobTypesTable types={v.jobTypes} currency={v.currency} onChange={(jobTypes) => set({ jobTypes })} />
      </section>
      <div className="sticky bottom-0 flex items-center gap-2 border-t bg-background py-3">
        <Button type="submit" disabled={!dirty || v.jobTypes.some((t) => !t.name.trim())}>Save changes</Button>
        <Button type="button" variant="outline" disabled={!dirty} onClick={() => setEdits({})}>Reset</Button>
        {dirty && <span role="status" className="text-xs text-muted-foreground">Unsaved changes</span>}
      </div>
    </form>
  )
}
