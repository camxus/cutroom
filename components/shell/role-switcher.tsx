'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Eye, LogIn, LogOut, Settings } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { projectSharing, projectsOf, useAllProjects } from '@/lib/projects'
import { useStore } from '@/lib/store'
import type { Role } from '@/lib/types'

export function RoleSwitcher() {
  const { role, session, clientEmail, viewAs, signOut, actorName, workspaces } = useStore()
  const projects = useAllProjects()
  const router = useRouter()

  if (!session) {
    return (
      <Button variant="outline" size="sm" render={<Link href="/sign-in" />} nativeButton={false}>
        <LogIn aria-hidden="true" />
        Sign in
      </Button>
    )
  }

  // Only a signed-in manager can switch views. The client views are the people invited to a project.
  const invited = session.manager
    ? [...new Set(workspaces.flatMap((w) => projectsOf(projects, w.id).flatMap((p) => projectSharing(p, w).invites.map((i) => i.email.toLowerCase()))))]
    : []
  const items: Record<string, string> = {
    manager: 'Manager',
    ...Object.fromEntries(invited.map((e) => [`client:${e}`, `Client: ${e}`])),
    public: 'Public visitor',
  }
  const who = session.manager ? (role === 'manager' ? actorName : session.email) : session.email

  return (
    <div className="flex items-center gap-2">
      {session.manager && (
        <>
          <label htmlFor="view-as" className="hidden items-center gap-1 text-xs font-medium text-muted-foreground lg:flex">
            <Eye className="size-3.5" aria-hidden="true" />
            View as
          </label>
          <Select
            value={role === 'client' ? `client:${clientEmail}` : role}
            onValueChange={(v) => {
              if (!v) return
              const [next, email] = String(v).split(':')
              viewAs(next as Role, email)
            }}
            items={items}
          >
            <SelectTrigger id="view-as" size="sm" className="h-8 w-[160px]" aria-label="View as">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end" className="w-64">
              {Object.entries(items).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
            </SelectContent>
          </Select>
        </>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="sm" aria-label={`Account, ${who}`} title={`Signed in as ${session.email}`} />}>
          <span className="flex size-6 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground" aria-hidden="true">
            {actorName.split(/\s+/).map((s) => s[0]).join('').slice(0, 2).toUpperCase()}
          </span>
          <span className="hidden max-w-32 truncate md:inline">{who}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onClick={() => router.push('/settings')}>
            <Settings aria-hidden="true" />
            Settings
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => signOut().catch((e) => toast.error(e.message))}>
            <LogOut aria-hidden="true" />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
