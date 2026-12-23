'use client'
import { useSearchParams } from 'next/navigation'
import { SharedWorkspaces, useSharedGroups } from '@/components/public/shared-workspaces'
import { AppShell } from '@/components/shell/app-shell'
import { WorkspaceView } from '@/components/workspace/workspace-view'
import { useSession } from '@/hooks/api/use-auth'
import { useWorkspaces } from '@/hooks/api/use-workspaces'

export default function Page() {
  const q = useSearchParams()
  const wsId = q.get('ws') ?? ''
  const { session, loading } = useSession()
  const { workspaces, loading: loadingWorkspaces } = useWorkspaces()
  const shared = useSharedGroups(wsId)
  if (loading || loadingWorkspaces) return null
  // Not a member: show the public projects of this workspace that were opened on this device.
  if (!workspaces.some((w) => w.id === wsId) && (shared.groups.length || (!session && shared.loading))) {
    return (
      <AppShell crumbs={[{ label: 'Workspaces', href: '/' }, { label: shared.groups[0]?.ws.client ?? 'Shared' }]}>
        <div className="mx-auto max-w-4xl p-4 md:p-6"><SharedWorkspaces wsId={wsId} /></div>
      </AppShell>
    )
  }
  return <WorkspaceView key={wsId} wsId={wsId} initialTab={q.get('tab') ?? undefined} />
}
