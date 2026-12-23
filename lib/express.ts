import { estimate } from './estimates'
import type { Job, Project } from './types'

export function isExpress(job: Job, delivery?: Record<string, number>) {
  if (!job.dueDate) return false
  const ready = new Date(job.createdAt)
  ready.setDate(ready.getDate() + estimate(job, delivery).days)
  return job.dueDate.slice(0, 10) < ready.toLocaleDateString('en-CA')
}
/** Job type price (or the project rate), plus the Express surcharge for this job. */
export function jobPrice(p: Project, job: Job) {
  const base = p.typePrices?.[job.type ?? 'other'] ?? p.rate
  if (!isExpress(job, p.delivery)) return base
  const v = p.expressValue ?? 0
  return Math.round((base + (p.expressType === 'flat' ? v : (base * v) / 100)) * 100) / 100
}
