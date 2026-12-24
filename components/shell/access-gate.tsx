'use client'

import Link from 'next/link'
import { Lock, Link2Off, SearchX } from 'lucide-react'
import { AuthPrompt } from '@/components/auth/auth-prompt'
import { Button } from '@/components/ui/button'
import { useAccess } from '@/hooks/api/use-access'
import { useSession } from '@/hooks/api/use-auth'
import { useAssets } from '@/hooks/api/use-assets'
import { useJobs } from '@/hooks/api/use-jobs'
import { useProjects } from '@/hooks/api/use-projects'
import { useManagers, useWorkspaces } from '@/hooks/api/use-workspaces'
import type { Access } from '@/lib/types'
import type { Workspace } from '@/lib/types'

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: typeof Lock
  title: string
  description: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <span className="flex size-10 items-center justify-center rounded-[3px] bg-secondary">
        <Icon className="size-5 text-muted-foreground" aria-hidden="true" />
      </span>
      <div className="flex max-w-sm flex-col gap-1">
        <h2 className="text-base font-semibold text-balance">{title}</h2>
        <p className="text-sm leading-relaxed text-pretty text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  )
}

export function AccessGate({ ws, projectId, children }: { ws?: Workspace; projectId?: string; children: (access: Access) => React.ReactNode }) {
  const { accessFor, accessForProject } = useAccess()
  const { session, loading: signingIn } = useSession()
  const loading = [useWorkspaces().loading, useProjects().loading, useJobs().loading, useAssets().loading, useManagers().loading].some(Boolean)
  const what = projectId ? 'project' : 'workspace'
  if (signingIn || loading) return <p role="status" className="p-6 text-sm text-muted-foreground">Loading…</p>
  if (!session) {
    return <EmptyState icon={Lock} title="Sign in required" description={`Sign in to open this ${what}. Public projects open with their public link.`} action={<AuthPrompt />} />
  }
  if (signingIn || loading) return <p role="status" className="p-6 text-sm text-muted-foreground">Loading…</p>
  if (!session) {
    return <EmptyState icon={Lock} title="Sign in required" description={`Sign in to open this ${what}. Public projects open with their public link.`} action={<AuthPrompt />} />
  }
  if (!ws) {
    return (
      <EmptyState
        icon={SearchX}
        title="Workspace not found"
        description="This workspace does not exist, or your email address has not been invited to it."
        action={<div className="flex items-center gap-2"><AuthPrompt /><Button variant="outline" render={<Link href="/" />} nativeButton={false}>Back to workspaces</Button></div>}
      />
    )
  }
  const access = projectId ? accessForProject(ws, projectId) : accessFor(ws)
  if (access === 'revoked') {
    return (
      <EmptyState
        icon={Link2Off}
        title="This link has been revoked"
        description="The owner turned off this share link. Ask them for a new one."
        action={<AuthPrompt />}
      />
    )
  }
  if (access === 'sign_in') {
    return (
      <EmptyState
        icon={Lock}
        title="Sign in required"
        description={`This ${what} is private. Sign in with an invited email address to continue.`}
        action={<AuthPrompt />}
      />
    )
  }
  if (access === 'none') {
    return (
      <EmptyState
        icon={Lock}
        title="You don't have access"
        description={`Your email address hasn't been invited to this ${what}. Ask the manager to invite you.`}
        action={<AuthPrompt />}
      />
    )
  }
  return <>{children(access)}</>
}
