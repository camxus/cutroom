'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { Link2Off, Lock } from 'lucide-react'
import { AuthPrompt } from '@/components/auth/auth-prompt'
import { EmptyState } from '@/components/shell/access-gate'
import { AppShell } from '@/components/shell/app-shell'
import { useSession } from '@/hooks/api/use-auth'
import { configured } from '@/lib/api/client'
import { projectsApi } from '@/lib/api/projectsApi'

/** Private share links. The token only says where to go; the database still requires an invited sign-in. */
export function ShareRedirect({ token }: { token: string }) {
  const router = useRouter()
  const { session, loading } = useSession()
  const q = useQuery({ queryKey: ['share', token], queryFn: () => projectsApi.resolveShare(token), enabled: configured && !!token, staleTime: 0 })
  // Old token links to public projects are dead: public projects use /p/<slug>.
  const target = q.data?.state === 'private' ? q.data : null
  React.useEffect(() => {
    if (target && session) router.replace(`/project?ws=${target.workspace_id}&id=${target.project_id}`)
  }, [target, session, router])
  const waiting = loading || (configured && !!token && q.isPending) || (!!target && !!session)

  return (
    <AppShell crumbs={[{ label: 'Shared link' }]}>
      {waiting ? (
        <p className="p-6 text-sm text-muted-foreground" aria-live="polite">Opening…</p>
      ) : target ? (
        <EmptyState icon={Lock} title="Sign in required" description="This project is private. Sign in with an invited email address to continue." action={<AuthPrompt />} />
      ) : (
        <EmptyState icon={Link2Off} title="This link is invalid" description="This share link is no longer active. Ask the workspace owner for a current link." action={<AuthPrompt />} />
      )}
    </AppShell>
  )
}
