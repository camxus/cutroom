import { estimate } from './estimates'
import { load } from './persist-lite'
import type { Project } from './projects'
import type { Job } from './types'

export function isExpress(job: Job, delivery = load<Project[]>('projects', []).find((p) => p.id === (job.projectId ?? `${job.workspaceId}-general`))?.delivery) {
  if (!job.dueDate) return false
  const ready = new Date(job.createdAt)
  ready.setDate(ready.getDate() + estimate(job, delivery).days)
  return job.dueDate.slice(0, 10) < ready.toLocaleDateString('en-CA')
}
export const typePrices = () => load<Record<string, number>>('type-prices', {})
/** Job type price (or the project rate), plus the Express surcharge for this job. */
export function jobPrice(p: Project, job: Job) {
  const base = (p.typePrices ?? typePrices())[job.type ?? 'other'] ?? p.rate
  if (!isExpress(job, p.delivery)) return base
  const v = p.expressValue ?? 0
  return Math.round((base + (p.expressType === 'flat' ? v : (base * v) / 100)) * 100) / 100
}
