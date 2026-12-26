'use client'
import * as React from 'react'
import Link from 'next/link'
import { Globe, Loader2, Lock, Plus, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { ConfirmDialog } from './confirm-dialog'
import { DeleteJobsDialog } from './delete-jobs-dialog'
import { CreateJobsDialog } from './create-jobs-dialog'
import { toast } from 'sonner'
import { AppShell } from '@/components/shell/app-shell'
import { AccessGate } from '@/components/shell/access-gate'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { generalId, useProjectActions, useProjects } from '@/hooks/api/use-projects'
import { useBilling } from '@/hooks/api/use-workspaces'
import type { Job, Project } from '@/lib/types'
import { byType, done, downloadInvoice, invoiceNumber, money, totals } from '@/lib/invoice'
import { StatusLozenge } from '@/components/status-lozenge'
import { useWorkspaces } from '@/hooks/api/use-workspaces'
import { useJobActions, useJobs } from '@/hooks/api/use-jobs'
import { EditableText } from '@/components/editable-text'
import { EditableTitle } from '@/components/editable-title'
import { Stamped } from '@/components/stamped'
import { DuplicateProjectDialog } from './duplicate-project-dialog'
import { JobEstimate, PriorityMenu, RequestActions } from '@/components/job/job-controls'
import { projectJobs } from './projects-panel'
import { SharingPanel } from './sharing-panel'
import { ProjectSettings } from './project-settings'

export function ProjectView({ wsId, projectId }: { wsId: string; projectId: string }) {
  const { workspaces } = useWorkspaces()
  const { jobs } = useJobs()
  const { updateJob } = useJobActions()
  const { projects } = useProjects(wsId)
  const actions = useProjectActions()
  const { billing } = useBilling(wsId)
  const [update, setUpdate] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [tab, setTab] = React.useState('Project')
  const [requesting, setRequesting] = React.useState(false)
  const [creating, setCreating] = React.useState(false)
  const [deletingJob, setDeletingJob] = React.useState<Job | null>(null)
  const [deletingProject, setDeletingProject] = React.useState(false)
  const router = useRouter()
  const ws = workspaces.find((w) => w.id === wsId)
  const p = projects.find((x) => x.id === projectId)
  // Only the changed columns are written, so two people editing different fields keep both.
  const save = (next: Project) => {
    if (!p) return
    const patch = Object.fromEntries(Object.entries(next).filter(([k, v]) => k !== 'sharing' && JSON.stringify(v) !== JSON.stringify(p[k as keyof Project])))
    if (Object.keys(patch).length) void actions.update(p.id, patch)
  }
  const isPublic = p?.sharing.visibility === 'public'
  const list = projectJobs(jobs, wsId, projectId)
  const pending = jobs.filter((j) => j.workspaceId === wsId && j.status === 'requested' && !j.requestDecision && (j.projectId ?? generalId(wsId)) === projectId)
  // Everything deleting the project removes, including requests the lists above leave out.
  const jobCount = jobs.filter((j) => j.workspaceId === wsId && j.projectId === projectId).length
  const isGeneral = projectId === generalId(wsId)
  const items = Object.fromEntries(projects.map((x) => [x.id, x.name]))

  return (
    <AppShell crumbs={[{ label: 'Workspaces', href: '/' }, { label: ws?.client ?? 'Workspace', href: `/w?ws=${wsId}` }]}>
      <AccessGate ws={ws} projectId={p ? projectId : undefined}>
        {(access) => {
          if (!ws || !p) return <p className="p-6">Project not found. <Link className="text-primary underline" href={`/w?ws=${wsId}&tab=projects`}>Back to projects</Link></p>
          const manage = access === 'manage'
          const sum = totals(p, list)
          const number = invoiceNumber(ws, p, projects)
          const invoice = async () => {
            setBusy(true)
            await new Promise((r) => setTimeout(r, 100))
            try { await downloadInvoice(ws, p, list, billing ?? { name: '', address: '', email: '', payment: '' }, number) }
            catch { toast.error('Could not create the PDF. Try again.') }
            finally { setBusy(false) }
          }
          const current = manage ? tab : 'Project'
          const currency = p.currency ?? 'CAD'
          // The right-hand column has one width for every row, so its separator forms a straight line.
          const side = `flex shrink-0 items-center gap-2 self-stretch border-l bg-card py-2 pl-3 sm:sticky sm:right-0 ${manage ? 'w-96' : 'w-52'}`
          const row = 'flex items-center gap-2'
          const title = 'w-52 flex-1 shrink-0 truncate py-2 text-primary hover:underline'
          const status = 'flex min-w-0 flex-1 justify-center [&>span]:flex-wrap [&>span]:justify-center'
          const card = 'flex flex-col gap-2 rounded-[3px] border bg-card p-4'
          const text = (label: string, key: 'notes') => (
            <section className={card}>
              <h2 className="font-semibold">{label}</h2>
              <EditableText value={p[key] ?? ''} canEdit={manage} onSave={(v) => save({ ...p, [key]: v })} placeholder="Add notes" />
            </section>
          )
          return (
            <div className="flex min-h-full flex-col">
              <div className={`flex flex-col gap-3 border-b bg-card px-4 pt-4 md:px-6 ${manage ? '' : 'pb-4'}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-xl font-semibold tracking-tight text-balance">
                        <EditableTitle value={p.name} canEdit={manage} onSave={(name) => save({ ...p, name })} label="Project name" placeholder="Add a project name" emptyText="Untitled project" className="text-xl font-semibold tracking-tight" />
                      </h1>
                      {isPublic
                        ? <Badge variant="info"><Globe aria-hidden="true" />Public</Badge>
                        : <Badge variant="neutral"><Lock aria-hidden="true" />Private</Badge>}
                      {access === 'view' && <Badge variant="neutral">View only</Badge>}
                    </div>
                    {access !== 'view' && <p className="text-sm text-muted-foreground">Total {money(sum.total, currency)}, received {money(sum.received, currency)}, balance due {money(sum.due, currency)}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {manage && <DuplicateProjectDialog wsId={wsId} project={p} />}
                    {access === 'contribute' && <Button onClick={() => setRequesting(true)}><Plus aria-hidden="true" />Request job</Button>}
                    {access === 'contribute' && <CreateJobsDialog ws={ws} defaultProjectId={p.id} open={requesting} onOpenChange={setRequesting} />}
                    {manage && <CreateJobsDialog ws={ws} defaultProjectId={p.id} open={creating} onOpenChange={setCreating} />}
                    <Button variant="outline" render={<Link href={`/deliverables?ws=${wsId}&project=${p.id}`} />} nativeButton={false}>View deliverables</Button>
                    {manage && <Button onClick={() => setCreating(true)}><Plus aria-hidden="true" />Create job</Button>}
                    {access !== 'view' && <Button disabled={busy || !done(list).length} onClick={invoice}>
                      {busy && <Loader2 className="animate-spin" aria-hidden="true" />}{busy ? 'Generating invoice…' : 'Download invoice'}
                    </Button>}
                  </div>
                </div>
                {manage && (
                  <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
                    <TabsList variant="line" className="-mb-px w-full justify-start [&>[role=tab]]:flex-none">
                      <TabsTrigger value="Project">Project</TabsTrigger>
                      <TabsTrigger value="Sharing" className="ml-auto">Sharing</TabsTrigger>
                      <TabsTrigger value="Project Settings">Project Settings</TabsTrigger>
                    </TabsList>
                  </Tabs>
                )}
              </div>

              <div className={`flex flex-col gap-4 p-4 md:p-6 ${current === 'Project' ? 'max-w-6xl' : 'max-w-3xl'}`}>
                {current === 'Sharing' && <SharingPanel project={p} />}

                {/* Stays mounted so unsaved edits survive a tab switch. */}
                {manage && <div hidden={current !== 'Project Settings'}><ProjectSettings key={p.id} project={p} onSave={save} /></div>}

                {current === 'Project Settings' && (
                  <section className={`${card} border-destructive/40`}>
                    <h2 className="font-semibold">Delete project</h2>
                    <p className="text-sm text-muted-foreground">
                      {isGeneral
                        ? 'General holds jobs that have no other project, so it cannot be deleted.'
                        : 'Removes the project and its jobs. To keep a job, move it to another project first.'}
                    </p>
                    {!isGeneral && <Button variant="destructive" className="self-start" onClick={() => setDeletingProject(true)}>Delete project</Button>}
                  </section>
                )}
                <ConfirmDialog
                  open={deletingProject}
                  onClose={() => setDeletingProject(false)}
                  title={`Delete ${p.name}?`}
                  description={`This removes the project, ${jobCount === 1 ? '1 job' : `${jobCount} jobs`} with their files and comments, its client invites, recurring schedules and share link. This cannot be undone.`}
                  typeToConfirm={p.name}
                  action="Delete project"
                  destructive
                  onConfirm={() => void actions.remove(p.id).then((left) => {
                    if (left === undefined) return
                    if (left) toast.warning(`Deleted ${p.name}, but ${left} files are still in Storage`)
                    else toast.success(`Deleted ${p.name}`)
                    router.replace(`/w?ws=${wsId}`)
                  })}
                />
                <DeleteJobsDialog jobs={deletingJob && [deletingJob]} onClose={() => setDeletingJob(null)} />

                {current === 'Project' && (
                  <>
                    <section className={card}>
                      <h2 className="font-semibold">Description</h2>
                      <EditableText value={p.description ?? ''} canEdit={manage} onSave={(description) => save({ ...p, description })} />
                    </section>
                    <section className={card}>
                      <h2 className="font-semibold">Completed work by job type</h2>
                      {done(list).length === 0 ? <p className="text-sm text-muted-foreground">Nothing approved yet. Jobs are charged once approved.</p> : (
                        <table className="w-full max-w-xl text-left text-sm">
                          <thead><tr className="border-b text-xs text-muted-foreground"><th scope="col" className="py-1">Job type</th><th scope="col">Jobs done</th><th scope="col" className="text-right">Amount</th></tr></thead>
                          <tbody>
                            {byType(p, list).map((r) => (
                              <tr key={r.name} className="border-b last:border-0">
                                <td className="py-1.5">{r.name}{r.unpriced && <span className="ml-2 text-xs text-destructive">No price set</span>}</td>
                                <td>{r.count}</td>
                                <td className="text-right">{money(r.amount, currency)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </section>
                    <section className={card}>
                      <h2 className="font-semibold">Jobs</h2>
                      <div className="overflow-x-auto overscroll-x-contain text-sm">
                        {/* The list is as wide as its widest row, and every row fills it. */}
                        <ul className="w-max min-w-full divide-y">
                          {pending.map((j) => (
                            <li key={j.id} className={row}>
                              <Link href={`/job?ws=${wsId}&job=${j.id}`} className={title}>{j.key} {j.title}</Link>
                              <div className={side}>
                                <span className={status}><StatusLozenge job={j} ws={ws} showRevision={false} /></span>
                                <RequestActions job={j} />
                              </div>
                            </li>
                          ))}
                          {list.map((j) => (
                            <li key={j.id} className={row}>
                              <Link href={`/job?ws=${wsId}&job=${j.id}`} className={title}>{j.key} {j.title}</Link>
                              <JobEstimate job={j} />
                              <div className={side}>
                                <span className="flex w-7 shrink-0 justify-center"><PriorityMenu job={j} iconOnly /></span>
                                <span className={status}><StatusLozenge job={j} ws={ws} showRevision={false} /></span>
                                {manage && (
                                  <Select value={projectId} items={items} onValueChange={(v) => v && updateJob(j.id, { projectId: String(v) }, 'moved the job to another project')}>
                                    <SelectTrigger className="h-8 w-40" aria-label={`Project for ${j.key}`}><SelectValue /></SelectTrigger>
                                    <SelectContent>{projects.map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}</SelectContent>
                                  </Select>
                                )}
                                {manage && (
                                  <Button variant="ghost" size="icon-sm" onClick={() => setDeletingJob(j)} aria-label={`Delete ${j.key}`}>
                                    <Trash2 />
                                  </Button>
                                )}
                              </div>
                            </li>
                          ))}
                          {!list.length && !pending.length && <li className="text-muted-foreground">No jobs in this project yet.</li>}
                        </ul>
                      </div>
                    </section>
                    {text('Notes', 'notes')}
                    <section className={card}>
                      <h2 className="font-semibold">Updates</h2>
                      {manage && (
                        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!update.trim()) return; save({ ...p, updates: [{ at: new Date().toISOString(), text: update.trim() }, ...(p.updates ?? [])] }); setUpdate('') }}>
                          <Input aria-label="New update" placeholder="Write an update" value={update} onChange={(e) => setUpdate(e.target.value)} />
                          <Button type="submit">Post update</Button>
                        </form>
                      )}
                      {p.updates?.map((u) => <p key={u.at} className="text-sm"><Stamped text={u.text} files={[]} /> <span className="text-xs text-muted-foreground">{new Date(u.at).toLocaleDateString('en-CA')}</span></p>)}
                      {!p.updates?.length && <p className="text-sm text-muted-foreground">No updates yet.</p>}
                    </section>
                  </>
                )}
              </div>
            </div>
          )
        }}
      </AccessGate>
    </AppShell>
  )
}
