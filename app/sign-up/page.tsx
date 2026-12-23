'use client'
import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Fields } from '@/components/activity/account'
import { RoleSelect } from '@/components/activity/roles'
import { authApi } from '@/lib/api/authApi'
import { configured } from '@/lib/api/client'

export default function Page() {
  const router = useRouter()
  const [who, setWho] = React.useState<Record<string, string> | null>(null) // memory only: holds the password
  return (
    <div className="mx-auto flex max-w-sm flex-col gap-4 p-6">
      <h1 className="text-xl font-semibold">Create your account</h1>
      <p className="text-sm text-muted-foreground">Step {who ? 2 : 1} of 2</p>
      {!configured && <p className="rounded-[3px] bg-info-subtle p-3 text-sm">Accounts need Supabase keys. See .env.example.</p>}
      {!who ? (
        <Fields action="Next" onSubmit={setWho} fields={[['first', 'First name'], ['last', 'Last name'], ['email', 'Email', 'email'], ['password', 'Password (8 characters or more)', 'password']]} />
      ) : (
        <RoleSelect label="Finish" onDone={async (roles) => {
          const next = new URLSearchParams(window.location.search).get('next')
          const to = next?.startsWith('/') && !next.startsWith('//') ? next : '/'
          if (!configured) return void toast.error('Supabase keys are missing')
          try {
            const signedIn = await authApi.signUp(who as { first: string; last: string; email: string; password: string }, roles)
            toast.success(signedIn ? 'Account created' : 'Check your email to verify your account')
            router.push(signedIn ? to : '/sign-in')
          } catch (e) { toast.error(e instanceof Error ? e.message : 'Sign-up failed') }
        }} />
      )}
    </div>
  )
}
