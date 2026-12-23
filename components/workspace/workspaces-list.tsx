'use client'
import { SharedWorkspaces } from '@/components/public/shared-workspaces'
import { AppDialog } from '@/components/app-dialog'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FolderOpen, Plus, Search } from 'lucide-react'
import { AppShell } from '@/components/shell/app-shell'
import { EmptyState } from '@/components/shell/access-gate'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useCreateWorkspace } from '@/hooks/api/use-workspaces'
import { useWorkspaces } from '@/hooks/api/use-workspaces'
import { useJobs } from '@/hooks/api/use-jobs'
import { useSession } from '@/hooks/api/use-auth'
import { useRole } from '@/hooks/api/use-access'
import { formatDate } from '@/lib/job-utils'
import { toast } from 'sonner'

function useMounted() {
  const [m, setM] = React.useState(false)
  React.useEffect(() => {
    setM(true)
  }, [])
  return m
}

function NewWorkspaceDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const createWorkspace = useCreateWorkspace()
  const router = useRouter()
  const [name, setName] = React.useState('')
  const [client, setClient] = React.useState('')
  const [key, setKey] = React.useState('')
  const [limit, setLimit] = React.useState('3')
  const keyValid = /^[A-Za-z]{2,5}$/.test(key)

  return (
    <AppDialog open={open} onOpenChange={onOpenChange} className="sm:max-w-md">
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault()
            if (!name.trim() || !client.trim() || !keyValid) return
            onOpenChange(false)
            const id = await createWorkspace({ name, client, key, defaultRevisionLimit: Math.max(0, Number(limit) || 0) })
            if (!id) return
            toast.success(`Created ${name}`)
            router.push(`/w?ws=${id}`)
          }}
        >
          <DialogHeader>
            <DialogTitle>Create workspace</DialogTitle>
            <DialogDescription>One workspace per client or campaign.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ws-name">Workspace name</Label>
            <Input id="ws-name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Acme — Q2 brand films" />
          </div>
          <div className="grid grid-cols-[1fr_96px] gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ws-client">Client</Label>
              <Input id="ws-client" value={client} onChange={(e) => setClient(e.target.value)} required placeholder="Acme Inc." />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ws-key">Key</Label>
              <Input
                id="ws-key"
                value={key}
                onChange={(e) => setKey(e.target.value.toUpperCase())}
                required
                maxLength={5}
                placeholder="ACM"
                aria-invalid={key.length > 0 && !keyValid}
                aria-describedby="ws-key-hint"
                className="font-mono uppercase"
              />
            </div>
          </div>
          <p id="ws-key-hint" className="-mt-2 text-xs text-muted-foreground">Key prefixes job numbers, 2–5 letters.</p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ws-limit">Default revision limit per job</Label>
            <Input id="ws-limit" type="number" min={0} max={20} value={limit} onChange={(e) => setLimit(e.target.value)} className="w-24" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={!name.trim() || !client.trim() || !keyValid}>Create workspace</Button>
          </DialogFooter>
        </form>
      </AppDialog>
  )
}

export function WorkspacesList() {
  const { jobs } = useJobs()
  const { session } = useSession()
  const { role } = useRole()
  const { workspaces: visibleWorkspaces, loading } = useWorkspaces()
  const [query, setQuery] = React.useState('')
  const [creating, setCreating] = React.useState(false)
  const mounted = useMounted() && !loading

  const list = visibleWorkspaces.filter((ws) =>
    `${ws.name} ${ws.client} ${ws.key}`.toLowerCase().includes(query.toLowerCase())
  )

  return (
    <AppShell crumbs={[{ label: 'Workspaces' }]}>
      <div className="mx-auto flex max-w-6xl flex-col gap-4 p-4 md:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="text-xl font-semibold tracking-tight">Workspaces</h1>
            <p className="text-sm text-muted-foreground">
              {role === 'manager'
                ? 'Every client workspace your studio manages.'
                : role === 'client'
                  ? `Workspaces shared with ${session?.email}.`
                  : session
                    ? 'Visitors open public projects with a share link.'
                    : 'Sign in to see your workspaces. Public projects open with a share link.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search workspaces"
                aria-label="Search workspaces"
                className="w-56 pl-8"
              />
            </div>
            {role === 'manager' && (
              <Button onClick={() => setCreating(true)}>
                <Plus aria-hidden="true" />
                Create workspace
              </Button>
            )}
          </div>
        </div>

        <div className="rounded-[3px] border bg-card">
          {!mounted ? (
            <div className="flex flex-col gap-3 p-4" aria-busy="true" aria-label="Loading workspaces">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-8 w-full" />
              ))}
            </div>
          ) : list.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              title={query ? 'No matching workspaces' : 'No workspaces yet'}
              description={
                query
                  ? 'Try a different search term.'
                  : role === 'manager'
                    ? 'Create a workspace to start organising jobs for a client.'
                    : 'Nothing has been shared with you yet.'
              }
              action={
                !session ? (
                  <Button render={<Link href="/sign-in" />} nativeButton={false}>Sign in</Button>
                ) : undefined
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-20">Key</TableHead>
                  <TableHead>Workspace</TableHead>
                  <TableHead className="hidden md:table-cell">Client</TableHead>
                  <TableHead className="text-right">Jobs</TableHead>
                  <TableHead className="hidden text-right lg:table-cell">In review</TableHead>
                  <TableHead className="hidden lg:table-cell">Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((ws) => {
                  const wsJobs = jobs.filter((j) => j.workspaceId === ws.id && j.requestDecision !== 'declined')
                  const inReview = wsJobs.filter((j) => j.status === 'for_review').length
                  return (
                    <TableRow key={ws.id}>
                      <TableCell className="font-mono text-xs text-muted-foreground">{ws.key}</TableCell>
                      <TableCell>
                        <Link
                          href={`/w?ws=${ws.id}`}
                          className="rounded-[3px] font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
                        >
                          {ws.name}
                        </Link>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">{ws.client}</TableCell>
                      <TableCell className="text-right font-mono">{wsJobs.length}</TableCell>
                      <TableCell className="hidden text-right font-mono lg:table-cell">{inReview}</TableCell>
                      <TableCell className="hidden text-muted-foreground lg:table-cell">{formatDate(ws.createdAt)}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </div>
        <SharedWorkspaces />
      </div>
      <NewWorkspaceDialog open={creating} onOpenChange={setCreating} />
    </AppShell>
  )
}
