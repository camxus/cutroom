'use client'
import * as React from 'react'
import { restoreFiles } from '@/lib/files'
import { bridge } from '@/lib/native'
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { toast } from 'sonner'

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = React.useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000 } },
    queryCache: new QueryCache({ onError: (e) => toast.error(e.message) }),
  }))
  // Render on the client only, so saved data and query strings are available on first paint.
  const [ready, setReady] = React.useState(false)
  React.useEffect(() => {
    restoreFiles().catch(() => {}).finally(() => setReady(true))
    const mac = bridge()
    if (!mac) return
    document.documentElement.classList.add('mac')
    // The header and the top of the sidebar move the window, except on their controls.
    const down = (e: MouseEvent) => {
      const el = e.target as Element
      if (e.button || !el.closest('header, .traffic') || el.closest('a, button, input, select, textarea, [role="combobox"]')) return
      e.preventDefault()
      mac.postMessage({ type: e.detail === 2 ? 'zoom' : 'drag' })
    }
    document.addEventListener('mousedown', down)
    return () => document.removeEventListener('mousedown', down)
  }, [])
  // Tells the Mac app the first screen is drawn, so it can fade the window in.
  React.useEffect(() => {
    if (!ready) return
    const t = setTimeout(() => bridge()?.postMessage({ type: 'ready' }), 50)
    return () => clearTimeout(t)
  }, [ready])
  if (!ready) return null
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
