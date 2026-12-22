import type { Job } from './types'

export const JOB_TYPES: Record<string, string> = { short: 'Short-form / reel', long: 'Long-form edit', trailer: 'Trailer / promo', motion: 'Motion graphics', colour: 'Colour grade', other: 'Other' }
export const DEFAULT_DAYS: Record<string, number> = { short: 3, long: 10, trailer: 7, motion: 7, colour: 3, other: 5 }
export const DAY_OPTIONS = [1, 2, 3, 5, 7, 10, 14, 21, 30]
export const dayLabels = Object.fromEntries(DAY_OPTIONS.map((d) => [String(d), d === 1 ? '1 day' : `${d} days`]))

/** A job's own estimate wins, then the project's default for its type. Calendar days from creation. */
export function estimate(job: Job, delivery?: Record<string, number>) {
  const type = job.type ?? 'other'
  const days = job.estimateDays ?? delivery?.[type] ?? DEFAULT_DAYS[type]
  const date = new Date(job.createdAt)
  date.setDate(date.getDate() + days)
  return { days, label: date.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) }
}
