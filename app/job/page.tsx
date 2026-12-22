'use client'
import { useSearchParams } from 'next/navigation'
import { JobView } from '@/components/job/job-view'

export default function Page() {
  const q = useSearchParams()
  return <JobView key={q.get('job')} wsId={q.get('ws') ?? ''} jobId={q.get('job') ?? ''} />
}
