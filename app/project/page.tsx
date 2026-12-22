'use client'
import { useSearchParams } from 'next/navigation'
import { ProjectView } from '@/components/workspace/project-view'

export default function Page() {
  const q = useSearchParams()
  return <ProjectView key={q.get('id')} wsId={q.get('ws') ?? ''} projectId={q.get('id') ?? ''} />
}
