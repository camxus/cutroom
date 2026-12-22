'use client'
import * as React from 'react'
import { toast } from 'sonner'
import { Choice } from '@/components/job/job-controls'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { DEFAULT_DAYS, JOB_TYPES, dayLabels } from '@/lib/estimates'
import { typePrices } from '@/lib/express'
import { CURRENCIES } from '@/lib/invoice'
import type { Project } from '@/lib/projects'

const pick = (p: Project) => ({
  currency: p.currency ?? 'CAD', rate: p.rate, downpayment: p.downpayment, expressType: p.expressType ?? ('percent' as const),
  expressValue: p.expressValue ?? 0, downpaymentPaid: p.downpaymentPaid, paid: p.paid,
  delivery: p.delivery ?? {}, typePrices: p.typePrices ?? typePrices(),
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
        {(['rate', 'downpayment'] as const).map((k) => (
          <label key={k} className="flex flex-col gap-1">{k === 'rate' ? 'Rate per job' : 'Downpayment'} ({v.currency})
            <Input type="number" min={0} className="w-36" value={v[k]} onChange={(e) => set({ [k]: number(e.target.value) })} />
          </label>
        ))}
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
        <p className="text-sm text-muted-foreground">Leave a price blank to use the rate per job.</p>
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b text-xs text-muted-foreground"><th scope="col" className="py-2">Job type</th><th scope="col">Price ({v.currency})</th><th scope="col">Delivery time</th></tr></thead>
          <tbody>
            {Object.entries(JOB_TYPES).map(([type, label]) => (
              <tr key={type} className="border-b last:border-0">
                <td className="py-1.5">{label}</td>
                <td className="py-1.5 pr-2">
                  <Input keepBlank type="number" min={0} className="w-28" aria-label={`Price for ${label}`} value={v.typePrices[type] ?? ''} onChange={(e) => {
                    const next = { ...v.typePrices }
                    if (e.target.value === '') delete next[type]; else next[type] = number(e.target.value)
                    set({ typePrices: next })
                  }} />
                </td>
                <td className="py-1.5"><Choice label={`Delivery time for ${label}`} value={String(v.delivery[type] ?? DEFAULT_DAYS[type])} items={dayLabels} className="w-28" onChange={(d) => set({ delivery: { ...v.delivery, [type]: Number(d) } })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <div className="sticky bottom-0 flex items-center gap-2 border-t bg-background py-3">
        <Button type="submit" disabled={!dirty}>Save changes</Button>
        <Button type="button" variant="outline" disabled={!dirty} onClick={() => setEdits({})}>Reset</Button>
        {dirty && <span role="status" className="text-xs text-muted-foreground">Unsaved changes</span>}
      </div>
    </form>
  )
}
