'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Eye, LogIn, LogOut, Settings } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useSession } from '@/hooks/api/use-auth'
import { useRole } from '@/hooks/api/use-access'
import { signOut } from '@/hooks/api/use-auth'
import type { Role } from '@/lib/types'

export function RoleSwitcher() {
  const { session } = useSession()
  const { role, viewAs } = useRole()
  const actorName = session?.name ?? ''
  const allowedViews: Role[] = session?.manager ? ['manager', 'client'] : ['client']
  const router = useRouter()

  if (!session) {
    return (
      <Button variant="outline" size="sm" render={<Link href="/sign-in" />} nativeButton={false}>
        <LogIn aria-hidden="true" />
        Sign in
      </Button>
    )
  }

  // Only the views this person added in their settings can be chosen.
  const items: Record<string, string> = {
    ...(allowedViews.includes('manager') ? { manager: 'Manager' } : {}),
    ...(allowedViews.includes('client') ? { client: 'Client' } : {}),
  }
  const who = role === 'manager' ? actorName : session.email

  return (
    <div className="flex items-center gap-2">
      {allowedViews.length > 1 && (
        <>
          <label htmlFor="view-as" className="hidden items-center gap-1 text-xs font-medium text-muted-foreground lg:flex">
            <Eye className="size-3.5" aria-hidden="true" />
            View as
          </label>
          <Select value={role} onValueChange={(v) => v && viewAs(v === 'client' ? 'client' : 'manager')} items={items}>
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
