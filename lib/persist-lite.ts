export function load<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(`cr:${key}`) ?? '') as T } catch { return fallback }
}
export const keep = (key: string, value: unknown) => { try { localStorage.setItem(`cr:${key}`, JSON.stringify(value)) } catch {} }
