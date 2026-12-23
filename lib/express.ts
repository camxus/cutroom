import { estimate, typeOf, typesOf } from './estimates'
import type { Job, JobType, Project } from './types'

export function isExpress(job: Job, types?: JobType[]) {
  // Scheduled work was agreed ahead of time, however late its job was created.
  if (!job.dueDate || job.recurring) return false
  const ready = new Date(job.createdAt)
  ready.setDate(ready.getDate() + estimate(job, types).days)
  return job.dueDate.slice(0, 10) < ready.toLocaleDateString('en-CA')
}
/** The price of the job's type, plus the Express surcharge. A type without a price counts as 0. */
export function jobPrice(p: Project, job: Job) {
  const base = typeOf(job, typesOf(p))?.price ?? 0
  if (!isExpress(job, p.jobTypes)) return base
  const v = p.expressValue ?? 0
  return Math.round((base + (p.expressType === 'flat' ? v : (base * v) / 100)) * 100) / 100
}
