'use client'
import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { Zap } from 'lucide-react'
import { AppDialog } from '@/components/app-dialog'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useSession } from '@/hooks/api/use-auth'
import { supabase, unwrap } from '@/lib/api/client'
import { formatBytes } from '@/lib/job-utils'
import { openExternal } from '@/lib/native'
import { closeUpgrade, setPro, useBlockedFiles } from '@/lib/upload-limit'

const UPGRADE_URL = process.env.NEXT_PUBLIC_UPGRADE_URL ?? ''

/** Keeps track of whether this account is Pro, and offers Pro when a file is too big. */
export function UpgradeDialog() {
  const { session } = useSession()
  const q = useQuery({
    queryKey: ['db', 'pro', session?.id],
    // A failed check counts as not Pro; it is not worth an error on every screen.
    queryFn: async () => { try { return !!unwrap(await supabase().from('pro_accounts').select('user_id').maybeSingle()) } catch { return false } },
    enabled: !!session,
  })
  React.useEffect(() => setPro(!!session && q.data === true), [session, q.data])
  const files = useBlockedFiles()

  return (
    <AppDialog open={files.length > 0} onOpenChange={(o) => !o && closeUpgrade()} className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><Zap className="size-4 text-primary" aria-hidden="true" />Upgrade to Pro</DialogTitle>
        <DialogDescription>
          Free accounts can upload files up to 50 MB. {files.length === 1 ? 'This file was' : 'These files were'} not added:
        </DialogDescription>
      </DialogHeader>
      <ul className="max-h-40 divide-y overflow-y-auto rounded-[3px] border">
        {files.map((f, i) => (
          <li key={`${f.name}-${i}`} className="flex items-center gap-2 px-3 py-1.5 text-sm">
            <span className="min-w-0 flex-1 truncate">{f.name}</span>
            <span className="font-mono text-xs text-muted-foreground">{formatBytes(f.size)}</span>
          </li>
        ))}
      </ul>
      <p className="text-sm">Pro lets you upload files over 50 MB.</p>
      {!UPGRADE_URL && <p className="text-xs text-muted-foreground">Upgrades are not open yet. You can add a link to the file instead.</p>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={closeUpgrade}>Not now</Button>
        <Button type="button" disabled={!UPGRADE_URL} onClick={() => void openExternal(UPGRADE_URL)}>Upgrade</Button>
      </DialogFooter>
    </AppDialog>
  )
}
