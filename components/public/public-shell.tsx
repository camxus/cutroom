'use client'

import Link from 'next/link'
import { Link2Off } from 'lucide-react'
import { EmptyState } from '@/components/shell/access-gate'
import { AppShell } from '@/components/shell/app-shell'
import { usePublicProject } from '@/hooks/api/use-public'
import type { PublicProject } from '@/lib/api/publicApi'

/** Loading and dead-link states shared by the /p screens. */
export function PublicShell({ slug, crumb, children }: { slug: string; crumb?: string; children: (data: PublicProject) => React.ReactNode }) {
  const { data, loading, failed } = usePublicProject(slug)
  const crumbs = [
    { label: 'Shared', href: '/' },
    { label: data?.project.name ?? 'Public link', href: `/p/${slug}` },
    ...(crumb ? [{ label: crumb }] : []),
  ]
  return (
    <AppShell crumbs={crumbs}>
      {loading ? (
        <p role="status" className="p-6 text-sm text-muted-foreground">Loading…</p>
      ) : !data ? (
        <EmptyState icon={Link2Off} title="This public link is not available" description={failed ? 'Please try again in a moment.' : 'Ask the project manager for a current public link.'} />
      ) : (
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 md:px-6">
          <p className="flex flex-wrap items-center justify-between gap-2 rounded-[3px] border bg-secondary px-3 py-2 text-xs text-muted-foreground">
            Public link · read-only
            {data.member && <Link className="text-primary underline" href={`/project?ws=${data.workspace.id}&id=${data.project.id}`}>Open with your access</Link>}
          </p>
          {children(data)}
        </div>
      )}
    </AppShell>
  )
}
