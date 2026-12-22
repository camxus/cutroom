type Bridge = { postMessage: (m: Record<string, string>) => void }
export const bridge = () => (window as unknown as { webkit?: { messageHandlers?: { native?: Bridge } } }).webkit?.messageHandlers?.native

/** Base address for share links. The Mac app has no public address of its own. */
export const webUrl = () => (bridge() ? (process.env.NEXT_PUBLIC_WEB_URL ?? '') : window.location.origin)

export async function saveFile(name: string, data: ArrayBuffer) {
  const blob = new Blob([data])
  const mac = bridge()
  if (mac) {
    const url = await new Promise<string>((done, fail) => {
      const r = new FileReader()
      r.onload = () => done(r.result as string)
      r.onerror = () => fail(r.error)
      r.readAsDataURL(blob)
    })
    mac.postMessage({ type: 'save', name, data: url.slice(url.indexOf(',') + 1) })
    return
  }
  const href = URL.createObjectURL(blob)
  Object.assign(document.createElement('a'), { href, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

export async function openExternal(url: string) {
  const mac = bridge()
  if (mac) mac.postMessage({ type: 'open', url })
  else window.open(url, '_blank', 'noopener,noreferrer')
}
