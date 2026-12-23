'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Clapperboard, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { keys } from '@/hooks/api/query-keys'
import { useSession } from '@/hooks/api/use-auth'
import { authApi } from '@/lib/api/authApi'
import { queryClient } from '@/lib/query-client'

const safe = (next: string | null) => (next?.startsWith('/') && !next.startsWith('//') ? next : '/')

/** The sign-in fields with a sign-up button. Used on the sign-in page and inside the sign-in dialog. */
export function SignInPanel({ onDone, signUpNext, heading = 'h1' }: { onDone: () => void; signUpNext: string; heading?: 'h1' | 'h2' }) {
  const router = useRouter()
  const [email, setEmail] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)
  const Heading = heading

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const value = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return setError('Enter a valid email address.')
    setPending(true)
    try {
      await authApi.signIn(value, password)
      // Wait for the new session before the next page reads it.
      await queryClient.fetchQuery({ queryKey: keys.session, queryFn: authApi.session, staleTime: 0 })
      onDone()
    } catch (err) { setError(err instanceof Error ? err.message : 'Sign-in failed.') }
    finally { setPending(false) }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-[3px] border bg-card p-6">
      <div className="flex flex-col gap-1">
        <Heading className="text-base font-semibold">Sign in</Heading>
        <p className="text-sm text-muted-foreground">
          Private projects are only visible to invited emails.
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">Email</Label>
        <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!error} aria-describedby={error ? 'signin-error' : undefined} />
      </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
      {error && <p id="signin-error" role="alert" className="rounded-[3px] bg-danger-subtle px-3 py-2 text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
        {pending ? 'Signing in…' : 'Sign in'}
      </Button>
      <div className="flex items-center justify-between gap-2 border-t pt-4">
        <span className="text-sm text-muted-foreground">New to cutONE?</span>
        <Button type="button" variant="outline" size="sm" onClick={() => router.push(`/sign-up?next=${encodeURIComponent(signUpNext)}`)}>Sign up</Button>
      </div>
    </form>
  )
}

export function SignInForm() {
  const { session } = useSession()
  const router = useRouter()
  const next = safe(useSearchParams().get('next'))
  return (
    <main className="flex min-h-dvh items-center justify-center bg-secondary p-4">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex items-center justify-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-[3px] bg-primary text-primary-foreground">
            <Clapperboard className="size-4" aria-hidden="true" />
          </span>
          <span className="text-lg font-semibold tracking-tight">cutONE</span>
        </div>
        <SignInPanel onDone={() => router.push(next)} signUpNext={next} />
        {session && <Link href="/" className="text-center text-sm text-primary hover:underline">Back to workspaces</Link>}
      </div>
    </main>
  )
}
