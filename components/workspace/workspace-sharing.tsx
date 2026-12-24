'use client'

import * as React from 'react'
import { UserMinus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useSession } from '@/hooks/api/use-auth'
import { useManagerActions, useManagers } from '@/hooks/api/use-workspaces'
import type { Workspace } from '@/lib/types'

export function WorkspaceSharing({ ws }: { ws: Workspace }) {
  const { session } = useSession()
  const { managers } = useManagers()
  const { add, remove } = useManagerActions()
  const [email, setEmail] = React.useState('')
  const owner = ws.ownerId === session?.id
  const list = managers.filter((m) => m.workspaceId === ws.id)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const value = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return void toast.error('Enter a valid email address')
    if (value === session?.email) return void toast.error('You already own this workspace')
    if (list.some((m) => m.email === value)) return void toast.error('Already a manager')
    if ((await add(ws.id, value)) === undefined) return
    setEmail('')
    toast.success(`Added ${value}`)
  }

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <div>
        <h2 className="text-base font-semibold">Workspace sharing</h2>
        <p className="text-sm text-muted-foreground">Workspaces are always private. Managers you add can run projects, jobs and files. Only the owner can manage this list and invoice details.</p>
      </div>
      {owner && (
        <form className="flex gap-2" onSubmit={submit}>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="manager@example.com" aria-label="Manager email" />
          <Button type="submit">Add manager</Button>
        </form>
      )}
      {owner && <p className="text-xs text-muted-foreground">No email is sent. Ask them to sign up, or sign in, with this address.</p>}
      <ul className="divide-y rounded-[3px] border bg-card text-sm">
        {list.length === 0 && <li className="px-4 py-3 text-muted-foreground">No other managers yet.</li>}
        {list.map((m) => (
          <li key={m.email} className="flex items-center gap-2 px-4 py-2">
            <span className="min-w-0 flex-1 truncate">{m.email}</span>
            {(owner || m.email === session?.email) && (
              <Button variant="ghost" size="sm" onClick={() => remove(ws.id, m.email).then((ok) => ok !== undefined && toast.success(`Removed ${m.email}`))}>
                <UserMinus aria-hidden="true" />{owner ? 'Remove' : 'Leave'}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
