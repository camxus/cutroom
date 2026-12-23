'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { SharedWorkspaces } from '@/components/public/shared-workspaces'
import { AppShell } from '@/components/shell/app-shell'
import { WorkspacesList } from '@/components/workspace/workspaces-list'
import { useSession } from '@/hooks/api/use-auth'
import { useSharedSlugs } from '@/lib/shared-store'

/** Signed in: your workspaces. Signed out: the public projects opened on this device, or sign-in. */
export function HomeGate() {
  const { session, loading } = useSession()
  const shared = useSharedSlugs().length
  const router = useRouter()
  React.useEffect(() => { if (!loading && !session && !shared) router.replace('/sign-in') }, [loading, session, shared, router])
  if (loading) return null
  if (session) return <WorkspacesList />
  if (!shared) return null
  return (
    <AppShell crumbs={[{ label: 'Shared with you' }]}>
      <div className="mx-auto max-w-4xl p-4 md:p-6"><SharedWorkspaces /></div>
    </AppShell>
  )
}
