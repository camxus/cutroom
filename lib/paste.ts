/** Cells copied from a spreadsheet: tabs between columns, new lines between rows. null for ordinary text. */
export function cells(text: string) {
  const trimmed = text.replace(/\r/g, '').replace(/\n+$/, '')
  return /[\t\n]/.test(trimmed) ? trimmed.split('\n').map((line) => line.split('\t').map((c) => c.trim())) : null
}

/** "$1,200.50" or "3 days" to a number. undefined when there is none. */
export function toNumber(value: string) {
  const n = Number.parseFloat(value.replace(/[^0-9.-]/g, ''))
  return Number.isFinite(n) && n >= 0 ? n : undefined
}
