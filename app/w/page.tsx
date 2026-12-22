'use client'
import { useSearchParams } from 'next/navigation'
import { WorkspaceView } from '@/components/workspace/workspace-view'

export default function Page() {
  const q = useSearchParams()
  return <WorkspaceView key={q.get('ws')} wsId={q.get('ws') ?? ''} initialTab={q.get('tab') ?? undefined} />
}
