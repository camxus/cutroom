import { jsPDF } from 'jspdf'
import { typeOf, typesOf } from './estimates'
import { isExpress, jobPrice } from './express'
import { saveFile } from './native'

import type { Job, Workspace, Billing, Project } from './types'

export const CURRENCIES: Record<string, string> = { CAD: 'CAD', USD: 'USD', EUR: 'EUR', GBP: 'GBP', AUD: 'AUD', NZD: 'NZD', CHF: 'CHF', JPY: 'JPY' }
export const money = (n: number, currency = 'CAD') => n.toLocaleString('en-CA', { style: 'currency', currency })

/** Only finished work is charged: jobs the client has approved. */
export const done = (jobs: Job[]) => jobs.filter((j) => j.status === 'approved')

export function totals(p: Project, jobs: Job[]) {
  const total = done(jobs).reduce((sum, j) => sum + jobPrice(p, j), 0)
  const received = p.paid ? total : p.downpaymentPaid ? p.downpayment : 0
  return { total, received, due: Math.max(0, total - received) }
}

/** Finished jobs grouped by type. `unpriced` types would be charged 0. */
export function byType(p: Project, jobs: Job[]) {
  const rows = new Map<string, { name: string; count: number; amount: number; unpriced: boolean }>()
  for (const j of done(jobs)) {
    const type = typeOf(j, typesOf(p))
    const id = type?.id ?? 'removed'
    const row = rows.get(id) ?? { name: type?.name ?? 'Removed type', count: 0, amount: 0, unpriced: type?.price === undefined }
    rows.set(id, { ...row, count: row.count + 1, amount: row.amount + jobPrice(p, j) })
  }
  return [...rows.values()]
}

/** Workspace key plus project shorthand, e.g. NWC-SLC. */
export function invoiceNumber(ws: Workspace, p: Project, all: Project[]) {
  const short = (name: string) => {
    const words = name.toUpperCase().match(/[A-Z0-9]+/g) ?? []
    return (words.length > 1 ? words.map((w) => w[0]).join('').slice(0, 4) : (words[0] ?? '').slice(0, 3)) || 'PRJ'
  }
  const code = short(p.name)
  const clash = all.some((o) => o.id !== p.id && short(o.name) === code)
  return `${ws.key}-${code}${clash ? `-${p.number}` : ''}`
}

export function downloadInvoice(ws: Workspace, p: Project, jobs: Job[], from: Billing, number: string) {
  const d = new jsPDF({ unit: 'pt', format: 'letter' })
  const t = totals(p, jobs)
  const lineItems = done(jobs)
  const cash = (n: number) => money(n, p.currency)
  const ink = '#172b4d', soft = '#626f86', blue = '#0c66e4'
  const text = (s: string | string[], x: number, y: number, size = 10, color = ink, bold = false, right = false) =>
    d.setFontSize(size).setTextColor(color).setFont('helvetica', bold ? 'bold' : 'normal').text(s, x, y, { align: right ? 'right' : 'left' })
  const fill = (c: string, y: number, h: number, x = 48, w = 516) => d.setFillColor(c).rect(x, y, w, h, 'F')
  fill(blue, 0, 8, 0, 612)
  text('Invoice', 48, 64, 28, blue, true)
  text(number, 564, 54, 12, ink, true, true)
  text(new Date().toLocaleDateString('en-CA'), 564, 70, 10, soft, false, true)
  text('From', 48, 108, 9, soft)
  text(d.splitTextToSize([from.name, from.address, from.email].filter(Boolean).join('\n') || '-', 230), 48, 124)
  text('Billed to', 320, 108, 9, soft)
  text(d.splitTextToSize(`${ws.client}\n${p.name}`, 240), 320, 124)
  let y = 200
  const head = () => { fill('#e9f2ff', y, 24); text('Job', 58, y + 16, 9, blue, true); text('Amount', 554, y + 16, 9, blue, true, true); y += 24 }
  const room = (h: number) => { if (y + h > 740) { d.addPage(); y = 48; head() } }
  head()
  for (const j of lineItems) {
    const lines: string[] = d.setFontSize(10).splitTextToSize(`${j.key}  ${j.title}${isExpress(j, p.jobTypes) ? '  (Express)' : ''}`, 380)
    const h = lines.length * 13 + 12
    room(h)
    text(lines, 58, y + 17)
    text(cash(jobPrice(p, j)), 554, y + 17, 10, ink, false, true)
    y += h
    d.setDrawColor('#dcdfe4').line(48, y, 564, y)
  }
  for (const r of byType(p, jobs)) {
    room(18)
    y += 18; text(`${r.name} × ${r.count}`, 58, y, 9, soft); text(cash(r.amount), 554, y, 9, soft, false, true)
  }
  room(140)
  for (const [label, v] of [
    ['Total', t.total],
    ...(p.downpayment > 0 ? [[`Downpayment (${p.downpaymentPaid || p.paid ? 'received' : 'due'})`, p.downpayment] as const] : []),
    ['Received', t.received],
  ] as const) {
    y += 20; text(label, 360, y, 10, soft); text(cash(v), 554, y, 10, ink, false, true)
  }
  y += 14; fill(blue, y, 34, 348, 216)
  text(`Balance due (${p.currency ?? 'CAD'})`, 360, y + 22, 11, '#ffffff', true); text(cash(t.due), 554, y + 22, 13, '#ffffff', true, true)
  y += 70
  if (from.payment) {
    const lines: string[] = d.setFontSize(10).splitTextToSize(from.payment, 516)
    room(16 + lines.length * 12)
    text('Payment details', 48, y, 9, soft); text(lines, 48, y + 16)
  }
  return saveFile(`${number}.pdf`, d.output('arraybuffer'))
}
