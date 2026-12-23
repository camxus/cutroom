'use client'
import * as React from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { keys } from '@/hooks/api/query-keys'
import { useSession } from '@/hooks/api/use-auth'
import { authApi, type Session } from '@/lib/api/authApi'
import { configured } from '@/lib/api/client'
import { queryClient } from '@/lib/query-client'
import { RoleChecks, withManager } from './roles'

export function Fields({ title, fields, action, initial = {}, onSubmit, disabled }: {
  title?: string; fields: [key: string, label: string, type?: string][]; action: string; disabled?: boolean
  initial?: Record<string, string>; onSubmit: (v: Record<string, string>) => unknown
}) {
  const [v, setV] = React.useState(initial)
  const [busy, setBusy] = React.useState(false)
  return (
    <form className="flex flex-col gap-2" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true)
      try { await onSubmit(v) } catch (err) { toast.error(err instanceof Error ? err.message : 'Something went wrong') } finally { setBusy(false) }
    }}>
      {title && <h2 className="font-semibold">{title}</h2>}
      {fields.map(([k, label, type = 'text']) => (
        <label key={k} className="flex flex-col gap-1 text-sm">{label}
          <Input required type={type} minLength={type === 'password' ? 8 : undefined} disabled={disabled} value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value })}
            autoComplete={type === 'password' ? (k === 'current' || action === 'Sign in' ? 'current-password' : 'new-password') : undefined} />
        </label>
      ))}
      <Button type="submit" className="self-start" disabled={busy || disabled}>{busy ? 'Please wait…' : action}</Button>
    </form>
  )
}

const KINDS = [['comment', 'Comments'], ['asset', 'Files'], ['job', 'Jobs'], ['revision', 'Revisions'], ['project', 'Projects'], ['payment', 'Payments']]

export function AccountSettings() {
  const { session, loading } = useSession()
  if (!configured) return <p className="rounded-[3px] bg-info-subtle p-3 text-sm">Account changes need Supabase keys in .env.local.</p>
  if (loading) return null
  if (!session) return <Fields title="Sign in to manage your account" action="Sign in" fields={[['email', 'Email', 'email'], ['password', 'Password', 'password']]} onSubmit={(v) => authApi.signIn(v.email, v.password)} />
  return <SettingsForm key={session.id} user={session} />
}

function SettingsForm({ user }: { user: Session }) {
  const [muted, setMuted] = React.useState(user.muted)
  const [roles, setRoles] = React.useState(user.roles)
  const [edits, setEdits] = React.useState<Record<string, string>>({})
  const [busy, setBusy] = React.useState(false)
  const initial: Record<string, string> = { first: user.first, last: user.last }
  const value = (k: string) => edits[k] ?? initial[k] ?? ''
  const prefs = (r: string[], m: string[]) => JSON.stringify([[...r].sort(), [...m].sort()])
  const dirty = prefs(roles, muted) !== prefs(user.roles, user.muted) || Object.keys(edits).some((k) => value(k) !== (initial[k] ?? ''))
  const done = (...keys: string[]) => setEdits((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await authApi.saveRoles(user.id, withManager(roles))
      await authApi.updateProfile({ first_name: value('first'), last_name: value('last'), muted })
      if ((edits.next || edits.current) && !(edits.next && edits.current)) throw new Error('Enter both your current and new password.')
      if (edits.next) { await authApi.changePassword(user.email, edits.current, edits.next); done('current', 'next') }
      if (edits.email) { await authApi.changeEmail(edits.email); done('email'); toast.message('Check your inbox. Your email changes after you verify it.') }
      done('first', 'last')
      toast.success('Settings saved')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Some settings could not be saved')
    } finally {
      await queryClient.invalidateQueries({ queryKey: keys.session })
      setBusy(false)
    }
  }
  const field = (k: string, label: string, type = 'text') => (
    <label className="flex flex-col gap-1 text-sm">{label}
      <Input type={type} minLength={k === 'next' ? 8 : undefined} autoComplete={k === 'current' ? 'current-password' : k === 'next' ? 'new-password' : undefined}
        value={value(k)} onChange={(e) => setEdits((all) => ({ ...all, [k]: e.target.value }))} />
    </label>
  )

  return (
    <>
      <form className="flex flex-col gap-6" onSubmit={submit}>
            <div className="flex flex-col gap-2"><h2 className="font-semibold">Profile</h2>{field('first', 'First name')}{field('last', 'Last name')}</div>
            <div className="flex flex-col gap-2"><h2 className="font-semibold">Change email</h2>
              <p className="text-sm text-muted-foreground">Current email: {user.email}{user.newEmail && `. Waiting for you to verify ${user.newEmail}.`}</p>
              {field('email', 'New email', 'email')}
            </div>
            <div className="flex flex-col gap-2"><h2 className="font-semibold">Change password</h2>{field('current', 'Current password', 'password')}{field('next', 'New password', 'password')}</div>
            <Button type="button" variant="outline" className="self-start" onClick={() => authApi.signOut().catch((e) => toast.error(e.message))}>Sign out</Button>
        <RoleChecks value={roles} onChange={setRoles} />
        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-2 font-semibold">Show activity for</legend>
          {KINDS.map(([id, label]) => (
            <label key={id} className="flex items-center gap-2">
              <Checkbox checked={!muted.includes(id)} onCheckedChange={(v) => setMuted(v ? muted.filter((m) => m !== id) : [...muted, id])} />{label}
            </label>
          ))}
        </fieldset>
        <div className="sticky bottom-0 flex items-center gap-2 border-t bg-background py-3">
          <Button type="submit" disabled={busy || !dirty}>{busy ? 'Saving…' : 'Save changes'}</Button>
          {dirty && <span role="status" className="text-xs text-muted-foreground">Unsaved changes</span>}
        </div>
      </form>
    </>
  )
}
