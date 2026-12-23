'use client'

import Link from 'next/link'
import { Folder } from 'lucide-react'
import { useSharedProjects } from '@/hooks/api/use-public'
import { useWorkspaces } from '@/hooks/api/use-workspaces'

/** Visited public projects by workspace. `wsId` limits to one; workspaces you belong to are left out. */
export function useSharedGroups(wsId?: string) {
  const { projects, loading } = useSharedProjects()
  const { workspaces } = useWorkspaces()
  const mine = new Set(workspaces.map((w) => w.id))
  const list = projects.filter((p) => !mine.has(p.workspace.id) && (!wsId || p.workspace.id === wsId))
  const groups = [...new Map(list.map((p) => [p.workspace.id, p.workspace])).values()].map((ws) => ({ ws, projects: list.filter((p) => p.workspace.id === ws.id) }))
  return { groups, loading }
}

export function SharedWorkspaces({ wsId }: { wsId?: string }) {
  const { groups, loading } = useSharedGroups(wsId)
  if (!groups.length) return loading ? <p role="status" className="text-sm text-muted-foreground">Loading…</p> : null
  return (
    <section className="flex flex-col gap-4" aria-label="Shared with you">
      <h2 className="text-base font-semibold">Shared with you</h2>
      {groups.map(({ ws, projects }) => (
        <div key={ws.id} className="flex flex-col gap-2">
          <Link href={`/w?ws=${ws.id}`} className="w-fit text-sm font-medium hover:underline">{ws.client} · {ws.name}</Link>
          <ul className="divide-y rounded-[3px] border bg-card">
            {projects.map((p) => (
              <li key={p.slug}>
                <Link href={`/p/${p.slug}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted">
                  <Folder className="size-4 text-primary" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.project.name}</span>
                  <span className="text-xs text-muted-foreground">{p.jobs.length} {p.jobs.length === 1 ? 'job' : 'jobs'}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}
