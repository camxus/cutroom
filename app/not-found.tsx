'use client'

import Link from 'next/link'
import { SearchX } from 'lucide-react'
import { AuthPrompt } from '@/components/auth/auth-prompt'
import { EmptyState } from '@/components/shell/access-gate'
import { Button } from '@/components/ui/button'

export default function NotFound() {
  return (
    <EmptyState
      icon={SearchX}
      title="Page not found"
      description="This page does not exist, or you may need to sign in to see it."
      action={
        <div className="flex items-center gap-2">
          <AuthPrompt />
          <Button variant="outline" render={<Link href="/" />} nativeButton={false}>Back to workspaces</Button>
        </div>
      }
    />
  )
}
