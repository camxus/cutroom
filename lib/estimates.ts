import type { Job, JobType } from './types'

/** What a project starts with until its owner edits the list. */
export const DEFAULT_TYPES: JobType[] = [
  { id: 'short', name: 'Short-form / reel', days: 3 }, { id: 'long', name: 'Long-form edit', days: 10 }, { id: 'trailer', name: 'Trailer / promo', days: 7 },
  { id: 'motion', name: 'Motion graphics', days: 7 }, { id: 'colour', name: 'Colour grade', days: 3 }, { id: 'other', name: 'Other', days: 5 },
]
export const typesOf = (project?: { jobTypes?: JobType[] }) => project?.jobTypes ?? DEFAULT_TYPES
/** undefined when the job's type was deleted from the project. */
export const typeOf = (job: Job, types: JobType[] = DEFAULT_TYPES) => types.find((t) => t.id === (job.type ?? 'other'))
export const DAY_OPTIONS = [1, 2, 3, 5, 7, 10, 14, 21, 30]
export const dayLabels = Object.fromEntries(DAY_OPTIONS.map((d) => [String(d), d === 1 ? '1 day' : `${d} days`]))

/** A job's own estimate wins, then its type's. Calendar days from creation. */
export function estimate(job: Job, types?: JobType[]) {
  const days = job.estimateDays ?? typeOf(job, types)?.days ?? 5
  const date = new Date(job.createdAt)
  date.setDate(date.getDate() + days)
  return { days, label: date.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) }
}
