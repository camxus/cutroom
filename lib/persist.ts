import { USE_MOCKS } from './env'

/** Real data is stored apart from demo data, so demo records never show when mocks are off. */
export const dataKey = (key: string) => (USE_MOCKS ? key : `live-${key}`)

export function load<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(`cutroom:${key}`) ?? 'null') ?? fallback } catch { return fallback }
}
export function save(key: string, value: unknown) {
  try { localStorage.setItem(`cutroom:${key}`, JSON.stringify(value)) } catch { /* storage full: keep working in memory */ }
}
