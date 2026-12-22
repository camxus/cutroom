'use client'

import * as React from 'react'
import { Copy, Globe, Link2Off, Lock, RefreshCw, Trash2, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { webUrl } from '@/lib/native'
import { projectSharing, type Project } from '@/lib/projects'
import { formatDate, newToken } from '@/lib/job-utils'
import type { ShareSettings, Workspace } from '@/lib/types'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'

export function SharingPanel({ ws, project, onSave }: { ws: Workspace; project: Project; onSave: (p: Project) => void }) {
  const [email, setEmail] = React.useState('')
  const [emailError, setEmailError] = React.useState<string | null>(null)
  const [confirm, setConfirm] = React.useState<'revoke' | 'regenerate' | null>(null)
  const [origin, setOrigin] = React.useState('')
  React.useEffect(() => setOrigin(webUrl()), [])

  const s = projectSharing(project, ws)
  const set = (patch: Partial<ShareSettings>) => onSave({ ...project, public: undefined, sharing: { ...s, ...patch } })
  const url = origin ? `${origin}/s?token=${s.token}` : 'Web address not set (NEXT_PUBLIC_WEB_URL)'

  async function copy() {
    try {
      if (!origin) return void toast.error('Set NEXT_PUBLIC_WEB_URL to share links')
      await navigator.clipboard.writeText(url)
      toast.success('Link copied')
    } catch {
      toast.error('Could not copy. Select the link and copy it manually.')
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <section aria-labelledby="vis-heading" className="flex flex-col gap-3">
        <h2 id="vis-heading" className="text-base font-semibold">Who can access</h2>
        <div role="radiogroup" aria-labelledby="vis-heading" className="grid gap-2 sm:grid-cols-2">
          {(
            [
              ['public', Globe, 'Public', 'Anyone with the link can view and download. No edits or prices.'],
              ['private', Lock, 'Private', 'Invited emails only, sign-in required. Clients can upload and review.'],
            ] as const
          ).map(([value, Icon, label, hint]) => (
            <label
              key={value}
              className={cn(
                'flex cursor-pointer gap-3 rounded-[3px] border-2 p-3 has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2',
                s.visibility === value ? 'border-primary bg-info-subtle' : 'border-border bg-card'
              )}
            >
              <input
                type="radio"
                name="visibility"
                checked={s.visibility === value}
                onChange={() => {
                  set({ visibility: value })
                  toast.success(`Project is now ${label.toLowerCase()}`)
                }}
                className="mt-0.5 size-4 accent-primary"
              />
              <span className="flex flex-col gap-0.5">
                <span className="flex items-center gap-1.5 text-sm font-medium"><Icon className="size-4" aria-hidden="true" />{label}</span>
                <span className="text-xs leading-relaxed text-muted-foreground">{hint}</span>
              </span>
            </label>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Invited clients can also contribute when the project is public, once signed in.
        </p>
      </section>

      <section aria-labelledby="link-heading" className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <h2 id="link-heading" className="text-base font-semibold">Share link</h2>
          {s.revoked ? <Badge variant="danger">Revoked</Badge> : <Badge variant="success">Active</Badge>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Input
            readOnly
            value={url}
            aria-label="Share link"
            onFocus={(e) => e.currentTarget.select()}
            className={cn('min-w-64 flex-1 font-mono text-xs', s.revoked && 'text-muted-foreground line-through')}
          />
          <Button variant="outline" onClick={copy} disabled={s.revoked}>
            <Copy aria-hidden="true" />
            Copy
          </Button>
          {s.revoked ? (
            <Button onClick={() => { set({ revoked: false }); toast.success('Link restored') }}>Restore link</Button>
          ) : (
            <Button variant="outline" onClick={() => setConfirm('revoke')}>
              <Link2Off aria-hidden="true" />
              Revoke
            </Button>
          )}
          <Button variant="outline" onClick={() => setConfirm('regenerate')}>
            <RefreshCw aria-hidden="true" />
            Regenerate
          </Button>
        </div>
      </section>

      <section aria-labelledby="invites-heading" className="flex flex-col gap-3">
        <h2 id="invites-heading" className="text-base font-semibold">Invited people</h2>
        <form
          noValidate
          className="flex flex-wrap items-start gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const value = email.trim().toLowerCase()
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return setEmailError('Enter a valid email address.')
            if (s.invites.some((i) => i.email.toLowerCase() === value)) return setEmailError('Already invited.')
            set({ invites: [...s.invites, { email: value, invitedAt: new Date().toISOString() }] })
            setEmail('')
            toast.success(`Invited ${value}`)
          }}
        >
          <div className="flex min-w-64 flex-1 flex-col gap-1">
            <Label htmlFor="invite-email" className="sr-only">Email address</Label>
            <Input
              id="invite-email"
              type="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setEmailError(null) }}
              placeholder="name@client.com"
              aria-invalid={!!emailError}
              aria-describedby={emailError ? 'invite-error' : undefined}
            />
            {emailError && <p id="invite-error" role="alert" className="text-xs text-destructive">{emailError}</p>}
          </div>
          <Button type="submit">
            <UserPlus aria-hidden="true" />
            Invite
          </Button>
        </form>
        {s.invites.length === 0 ? (
          <p className="rounded-[3px] border border-dashed p-4 text-sm text-muted-foreground">No one has been invited yet.</p>
        ) : (
          <ul className="divide-y rounded-[3px] border bg-card">
            {s.invites.map((i) => (
              <li key={i.email} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="flex size-7 items-center justify-center rounded-full bg-secondary text-xs font-semibold uppercase">
                  {(i.name ?? i.email).slice(0, 1)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{i.name ?? i.email}</span>
                  <span className="truncate text-xs text-muted-foreground">{i.name ? `${i.email} · ` : ''}Invited {formatDate(i.invitedAt)}</span>
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${i.email}`}
                  onClick={() => {
                    set({ invites: s.invites.filter((x) => x.email !== i.email) })
                    toast.message(`Removed ${i.email}`)
                  }}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === 'revoke' ? 'Revoke share link?' : 'Regenerate share link?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === 'revoke'
                ? 'Anyone using the current link will lose access until you restore it. Invites stay in place.'
                : 'A new link is created and the old one stops working immediately.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant={confirm === 'revoke' ? 'destructive' : 'default'}
              onClick={() => {
                if (confirm === 'revoke') {
                  set({ revoked: true })
                  toast.success('Link revoked')
                } else {
                  set({ token: newToken(), revoked: false })
                  toast.success('New link generated')
                }
                setConfirm(null)
              }}
            >
              {confirm === 'revoke' ? 'Revoke' : 'Regenerate'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
