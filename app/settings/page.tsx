'use client'
import Link from 'next/link'
import { AccountSettings } from '@/components/activity/account'
import { AppShell } from '@/components/shell/app-shell'

export default function Page() {
  return (
    <AppShell crumbs={[{ label: 'Workspaces', href: '/' }, { label: 'User settings' }]}>
      <div className="h-full overflow-y-auto">
        <div className="flex max-w-md flex-col gap-6 px-6 pt-6">
          <h1 className="text-xl font-semibold">User settings</h1>
          <Link href="/sign-up" className="text-sm text-primary underline">Open the sign-up wizard</Link>
          <AccountSettings />
        </div>
      </div>
    </AppShell>
  )
}
