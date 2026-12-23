'use client'
import { useSharedGroups } from '@/components/public/shared-workspaces'
import * as React from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'

export function PageLoader({ children }: { children: React.ReactNode }) {
  const path = usePathname()
  const q = useSearchParams()
  // A new key replays the fade whenever the page or the record it shows changes.
  const page = [path, q.get('ws'), q.get('id'), q.get('job')].join()
  const mock = process.env.NEXT_PUBLIC_MOCK_LOADING === 'true'
  const [done, setDone] = React.useState('')
  const [pull, setPull] = React.useState(0)
  const start = React.useRef<number | null>(null)
  React.useEffect(() => {
    if (!mock) return
    const t = setTimeout(() => setDone(path), 1200)
    return () => clearTimeout(t)
  }, [path, mock])
  if (mock && done !== path) return <div role="status" aria-label="Loading" className="flex flex-col gap-3 p-6">{[40, 100, 100, 70, 100].map((w, i) => <div key={i} style={{ width: `${w}%` }} className="h-10 animate-pulse rounded-[3px] bg-secondary" />)}</div>
  const atTop = (el: Element | null): boolean => !el || (el.scrollTop <= 0 && atTop(el.parentElement))
  return (
    <div className="h-full" onTouchStart={(e) => { start.current = atTop(e.target as Element) ? e.touches[0].clientY : null }}
      onTouchMove={(e) => { if (start.current !== null) setPull(Math.max(0, e.touches[0].clientY - start.current)) }}
      onTouchEnd={() => { if (pull > 90) location.reload(); setPull(0) }}>
      {pull > 20 && <p role="status" className="p-2 text-center text-xs text-muted-foreground">{pull > 90 ? 'Release to refresh' : 'Pull to refresh'}</p>}
      <div key={page} className="page-in h-full">{children}</div>
    </div>
  )
}

export function SharedProjects({ onNavigate }: { onNavigate?: () => void }) {
  const { groups } = useSharedGroups()
  if (!groups.length) return null
  return (
    <div className="px-2 py-2 text-sm">
      <p className="text-xs font-semibold text-muted-foreground">Shared with you</p>
      {groups.map(({ ws, projects }) => (
        <div key={ws.id} className="pt-1">
          <Link href={`/w?ws=${ws.id}`} onClick={onNavigate} className="block truncate font-medium hover:underline">{ws.client}</Link>
          {projects.map((p) => <Link key={p.slug} onClick={onNavigate} href={`/p/${p.slug}`} className="block truncate pl-3 text-primary hover:underline">{p.project.name}</Link>)}
        </div>
      ))}
    </div>
  )
}
