'use client'

import * as React from 'react'
import { Copy, CopyPlus, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cells, toNumber } from '@/lib/paste'
import type { JobType } from '@/lib/types'
import { uid } from '@/lib/job-utils'

const blank = (): JobType => ({ id: uid('type'), name: '', days: 5 })
const days = (value: string, fallback: number) => Math.min(365, Math.max(1, Math.round(toNumber(value) ?? fallback)))

/** Columns are name, price, delivery days. */
export function JobTypesTable({ types, currency, onChange }: { types: JobType[]; currency: string; onChange: (types: JobType[]) => void }) {
  const patch = (i: number, p: Partial<JobType>) => onChange(types.map((t, n) => (n === i ? { ...t, ...p } : t)))

  function paste(e: React.ClipboardEvent, row: number, col: number) {
    const grid = cells(e.clipboardData.getData('text'))
    if (!grid) return
    e.preventDefault()
    // Drop a copied header row.
    if (col === 0 ? /^(job type|type|name)$/i.test(grid[0][0] ?? '') : toNumber(grid[0][0] ?? '') === undefined) grid.shift()
    const next = types.map((t) => ({ ...t }))
    grid.forEach((line, n) => {
      let target: JobType | undefined
      if (col === 0) {
        // Match by name, so pasting a price list never renames a type that jobs already use.
        const name = (line[0] ?? '').slice(0, 60)
        if (!name) return
        target = next.find((t) => t.name.toLowerCase() === name.toLowerCase())
        if (!target) {
          target = next.find((t) => !t.name) ?? blank()
          if (!next.includes(target)) next.push(target)
          target.name = name
        }
      } else {
        // Number columns fill downwards from the chosen row.
        target = next[row + n]
        if (!target) return
      }
      line.forEach((value, offset) => {
        if (!value) return
        if (col + offset === 1) target.price = toNumber(value) ?? target.price
        if (col + offset === 2) target.days = days(value, target.days)
      })
    })
    onChange(next.slice(0, 100))
    toast.success(`Pasted ${grid.length} row${grid.length === 1 ? '' : 's'}. Save to keep them.`)
  }

  async function copy() {
    const text = [['Job type', `Price (${currency})`, 'Delivery days'], ...types.map((t) => [t.name, t.price ?? '', t.days])].map((r) => r.join('\t')).join('\n')
    try { await navigator.clipboard.writeText(text); toast.success('Table copied') } catch { toast.error('Could not copy the table') }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead><tr className="border-b text-xs text-muted-foreground">
            <th scope="col" className="py-2">Job type</th><th scope="col">Price ({currency})</th><th scope="col">Delivery days</th><th scope="col"><span className="sr-only">Row actions</span></th>
          </tr></thead>
          <tbody>
            {types.map((t, i) => (
              <tr key={t.id} className="border-b last:border-0">
                <td className="py-1.5 pr-2"><Input aria-label={`Name, row ${i + 1}`} aria-invalid={!t.name.trim()} maxLength={60} value={t.name} onPaste={(e) => paste(e, i, 0)} onChange={(e) => patch(i, { name: e.target.value })} /></td>
                <td className="py-1.5 pr-2"><Input keepBlank type="number" min={0} step="any" className="w-28" aria-label={`Price, row ${i + 1}`} value={t.price ?? ''} onPaste={(e) => paste(e, i, 1)} onChange={(e) => patch(i, { price: e.target.value === '' ? undefined : toNumber(e.target.value) })} /></td>
                <td className="py-1.5 pr-2"><Input type="number" min={1} max={365} className="w-24" aria-label={`Delivery days, row ${i + 1}`} value={t.days} onPaste={(e) => paste(e, i, 2)} onChange={(e) => patch(i, { days: days(e.target.value, t.days) })} /></td>
                <td className="py-1.5 text-right whitespace-nowrap">
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Duplicate ${t.name || 'row'}`} disabled={types.length >= 100} onClick={() => onChange([...types.slice(0, i + 1), { ...t, id: uid('type'), name: `${t.name} (copy)`.slice(0, 60) }, ...types.slice(i + 1)])}><CopyPlus aria-hidden="true" /></Button>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Delete ${t.name || 'row'}`} disabled={types.length === 1} onClick={() => onChange(types.filter((_, n) => n !== i))}><Trash2 aria-hidden="true" /></Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" disabled={types.length >= 100} onClick={() => onChange([...types, blank()])}><Plus aria-hidden="true" />Add job type</Button>
        <Button type="button" variant="ghost" size="sm" onClick={copy}><Copy aria-hidden="true" />Copy table</Button>
      </div>
    </div>
  )
}
