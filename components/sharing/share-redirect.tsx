'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Link2Off } from 'lucide-react'
import { projectSharing, projectsOf, useAllProjects } from '@/lib/projects'
import { useStore } from '@/lib/store'
import { AuthPrompt } from '@/components/auth/auth-prompt'
import { AppShell } from '@/components/shell/app-shell'
import { EmptyState } from '@/components/shell/access-gate'

export function ShareRedirect({ token }: { token: string }) {
  const { workspaces, role, viewAs } = useStore()
  const router = useRouter()
  const projects = useAllProjects()
  const shared = workspaces.flatMap((w) => projectsOf(projects, w.id).map((p) => ({ w, p, s: projectSharing(p, w) }))).find((x) => x.s.token === token)
  // Links made before sharing moved to projects still open their workspace.
  const ws = shared?.w ?? workspaces.find((w) => w.sharing.token === token)

  React.useEffect(() => {
    if (!ws) return
    // A manager opening a public link sees what a visitor sees.
    if (role === 'manager' && (shared?.s ?? ws.sharing).visibility === 'public') viewAs('public')
    router.replace(shared ? `/project?ws=${ws.id}&id=${shared.p.id}&shared=1` : `/w?ws=${ws.id}`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws?.id])

  return (
    <AppShell crumbs={[{ label: 'Shared link' }]}>
      {ws ? (
        <p className="p-6 text-sm text-muted-foreground" aria-live="polite">Opening…</p>
      ) : (
        <EmptyState
          icon={Link2Off}
          title="This link is invalid"
          description="The share link may have been regenerated or revoked. Ask the workspace owner for a new one."
          action={<AuthPrompt />}
        />
      )}
    </AppShell>
  )
}
