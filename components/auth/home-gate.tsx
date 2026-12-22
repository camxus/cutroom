'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { useStore } from '@/lib/store'
import { WorkspacesList } from '@/components/workspace/workspaces-list'

/** The default page: the workspaces for signed-in people, the sign-in page for everyone else. */
export function HomeGate() {
  const { session } = useStore()
  const router = useRouter()
  React.useEffect(() => { if (!session) router.replace('/sign-in') }, [session, router])
  if (!session) return null
  return <WorkspacesList />
}
