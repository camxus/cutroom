'use client'
import { useSearchParams } from 'next/navigation'
import { DeliverablesGallery } from '@/components/deliverables/deliverables-gallery'

export default function Page() {
  const q = useSearchParams()
  return <DeliverablesGallery wsId={q.get('ws') ?? ''} projectId={q.get('project') ?? undefined} />
}
