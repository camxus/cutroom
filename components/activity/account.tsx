'use client'
import * as React from 'react'
import type { User } from '@supabase/supabase-js'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { supabase } from '@/lib/api/client'
import * as account from '@/lib/account'
import { RoleChecks, withManager } from './roles'
import { load, save } from '@/lib/persist'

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
  const on = account.connected()
  const [user, setUser] = React.useState<User | null>(null)
  const [muted, setMuted] = React.useState<string[]>(() => load('muted', []))
  const [roles, setRoles] = React.useState<string[]>(() => load('roles', []))
  const [edits, setEdits] = React.useState<Record<string, string>>({})
  const [saved, setSaved] = React.useState(() => JSON.stringify([load('roles', []), load('muted', [])]))
  const [busy, setBusy] = React.useState(false)
  React.useEffect(() => {
    if (!on) return
    const { data } = supabase().auth.onAuthStateChange((_, s) => setUser(s?.user ?? null))
    return () => data.subscription.unsubscribe()
  }, [on])
  // The roles saved on the account decide which views this person can use.
  React.useEffect(() => {
    if (!user) return
    account.loadRoles().then((r) => {
      setRoles(r)
      setSaved(JSON.stringify([r, load('muted', [])]))
    }).catch(() => {})
  }, [user?.id])
  const initial: Record<string, string> = { first: user?.user_metadata.first_name ?? '', last: user?.user_metadata.last_name ?? '' }
  const value = (k: string) => edits[k] ?? initial[k] ?? ''
  const dirty = JSON.stringify([roles, muted]) !== saved || Object.keys(edits).some((k) => value(k) !== (initial[k] ?? ''))
  const done = (...keys: string[]) => setEdits((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    save('roles', withManager(roles)); save('muted', muted); setSaved(JSON.stringify([roles, muted]))
    try {
      if (user) {
        await account.saveRoles(withManager(roles))
        if ((edits.next || edits.current) && !(edits.next && edits.current)) throw new Error('Enter both your current and new password.')
        if (value('first') !== initial.first || value('last') !== initial.last) { await account.updateProfile(value('first'), value('last')); done('first', 'last') }
        if (edits.next) { await account.changePassword(user.email!, edits.current, edits.next); done('current', 'next') }
        if (edits.email) { await account.changeEmail(edits.email); done('email'); toast.message('Check your inbox. Your email changes after you verify it.') }
      }
      toast.success('Settings saved')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Some settings could not be saved')
    } finally {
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
      {!on && <p className="rounded-[3px] bg-info-subtle p-3 text-sm">Account changes need Supabase keys in .env.local.</p>}
      {on && !user && <Fields title="Sign in to manage your account" action="Sign in" fields={[['email', 'Email', 'email'], ['password', 'Password', 'password']]} onSubmit={(v) => account.signIn(v.email, v.password)} />}
      <form className="flex flex-col gap-6" onSubmit={submit}>
        {user && (
          <>
            <div className="flex flex-col gap-2"><h2 className="font-semibold">Profile</h2>{field('first', 'First name')}{field('last', 'Last name')}</div>
            <div className="flex flex-col gap-2"><h2 className="font-semibold">Change email</h2>
              <p className="text-sm text-muted-foreground">Current email: {user.email}{user.new_email && `. Waiting for you to verify ${user.new_email}.`}</p>
              {field('email', 'New email', 'email')}
            </div>
            <div className="flex flex-col gap-2"><h2 className="font-semibold">Change password</h2>{field('current', 'Current password', 'password')}{field('next', 'New password', 'password')}</div>
            <Button type="button" variant="outline" className="self-start" onClick={() => account.signOut().catch((e) => toast.error(e.message))}>Sign out</Button>
          </>
        )}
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
