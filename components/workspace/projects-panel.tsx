'use client'
import * as React from 'react'
import Link from 'next/link'
import { ChevronRight, Folder } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { generalId, useProjectActions, useProjects } from '@/hooks/api/use-projects'
import { money, totals } from '@/lib/invoice'
import { useJobs } from '@/hooks/api/use-jobs'
import { useAccess } from '@/hooks/api/use-access'
import type { Job, Workspace } from '@/lib/types'

export const projectJobs = (jobs: Job[], wsId: string, id: string) =>
  jobs.filter((j) => j.workspaceId === wsId && j.status !== 'requested' && j.requestDecision !== 'declined' && (j.projectId ?? generalId(wsId)) === id)

export function ProjectsPanel({ ws, manage }: { ws: Workspace; manage: boolean }) {
  const { jobs } = useJobs()
  const { accessForProject } = useAccess()
  const { projects } = useProjects(ws.id)
  const { create } = useProjectActions()
  const [name, setName] = React.useState('')
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      {manage && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { create(ws.id, { name: name.trim(), number: Math.max(0, ...projects.map((p) => p.number)) + 1, rate: 500 }); setName('') } }}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New project name" aria-label="New project name" />
          <Button type="submit">Add project</Button>
        </form>
      )}
      <ul className="divide-y overflow-hidden rounded-[3px] border bg-card">
        {projects.filter((p) => ['manage', 'contribute', 'view'].includes(accessForProject(ws, p.id))).map((p) => {
          const n = projectJobs(jobs, ws.id, p.id).length
          const { due } = totals(p, projectJobs(jobs, ws.id, p.id))
          return (
            <li key={p.id}>
              <Link href={`/project?ws=${ws.id}&id=${p.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted focus-visible:bg-muted">
                <span className="rounded-[3px] bg-info-subtle p-2 text-primary"><Folder className="size-4" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.name}</span>
                  <span className="text-xs text-muted-foreground">{n} {n === 1 ? 'job' : 'jobs'}</span>
                </span>
                <span className="text-sm text-muted-foreground">{accessForProject(ws, p.id) === 'view' ? '' : due ? `${money(due, p.currency)} due` : p.paid && n ? 'Paid' : ''}</span>
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
