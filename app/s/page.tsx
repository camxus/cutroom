'use client'
import { useSearchParams } from 'next/navigation'
import { ShareRedirect } from '@/components/sharing/share-redirect'

export default function Page() {
  const q = useSearchParams()
  return <ShareRedirect token={q.get('token') ?? ''} />
}
