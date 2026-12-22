'use client'

import * as React from 'react'
import { load, save, dataKey } from './persist'
import { useSession, type Session } from './session'
import { generalId, projectsOf, useAllProjects } from './projects'
import { projectAccess, workspaceAccess, type Access } from './access'
import { keepFiles } from './files'
import { toast } from 'sonner'
import { DEMO_CLIENTS, INITIAL_ASSETS, INITIAL_JOBS, INITIAL_WORKSPACES, MANAGER } from './mock-data'
import { USE_MOCKS } from './env'
import { isExpress } from './express'
import type {
  ActivityEntry,
  Asset,
  Job,
  JobStatus,
  Priority,
  RevisionLimitOverride,
  Role,
  Workspace,
} from './types'
import { STATUS_LABEL, atRevisionLimit, newToken, uid } from './job-utils'

export interface JobDraft {
  title: string
  description: string
  dueDate: string
  priority: Priority
  type?: string
  assetIds: string[]
}

export type { Access }

interface StoreValue {
  role: Role
  /** A signed-in manager can look at the app as a client or a visitor. */
  viewAs: (role: Role, email?: string) => void
  /** The views this user may switch between, from their saved roles. */
  allowedViews: Role[]
  session: Session | null
  clientEmail: string | null
  signIn: (s: Session) => void
  signOut: () => Promise<void>
  actorName: string
  workspaces: Workspace[]
  jobs: Job[]
  assets: Asset[]
  accessFor: (ws: Workspace) => Access
  accessForProject: (ws: Workspace, projectId: string) => Access
  /** Every record, including what the current viewer cannot see. For the activity recorder only. */
  allJobs: Job[]
  allAssets: Asset[]
  visibleWorkspaces: Workspace[]
  createWorkspace: (input: { name: string; client: string; key: string; defaultRevisionLimit: number }) => Workspace
  updateWorkspace: (id: string, patch: Partial<Workspace>) => void
  createJobs: (wsId: string, drafts: JobDraft[]) => Job[]
  duplicateJobs: (ids: string[], includeAssets: boolean) => Job[]
  setStatus: (ids: string[], status: JobStatus) => void
  updateJob: (id: string, patch: Partial<Job>, log?: string) => void
  addAssets: (assets: Asset[]) => void
  linkAssets: (jobId: string, assetIds: string[]) => void
  unlinkAsset: (jobId: string, assetId: string) => void
  deleteAssets: (ids: string[]) => void
  submitRevision: (jobId: string, fileIds: string[], note?: string) => void
  approve: (jobId: string) => void
  requestChanges: (jobId: string, note: string) => void
  requestExtraRevision: (jobId: string, note: string) => void
  resolveExtraRevision: (jobId: string, grant: boolean) => void
  resolveJobRequest: (jobId: string, accept: boolean) => void
  setLimitOverride: (jobId: string, override: RevisionLimitOverride | null) => void
}

const StoreContext = React.createContext<StoreValue | null>(null)

/** Saved records, plus the demo ones in demo mode if they are missing (an older build could save empty lists over them). */
function stored<T extends { id: string }>(key: string, demo: T[]): T[] {
  const saved = load<T[]>(dataKey(key), [])
  if (!USE_MOCKS) return saved
  const ids = new Set(demo.map((d) => d.id))
  return saved.some((x) => ids.has(x.id)) ? saved : [...saved, ...demo]
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const auth = useSession()
  const session = auth.session ?? null
  const [view, setView] = React.useState<{ role: Role; email?: string }>({ role: 'manager' })
  // A person can only view as a role they have added in their user settings.
  const allowed: Role[] = session ? [...(session.manager ? (['manager'] as const) : []), ...(session.roles.includes('client') || !session.manager ? (['client'] as const) : [])] : []
  const role: Role = !session ? 'public' : view.role === 'public' || allowed.includes(view.role) ? view.role : allowed[0]
  const clientEmail = !session ? null : role === 'client' ? session.email : null
  const [workspaces, setWorkspaces] = React.useState<Workspace[]>(() => stored('workspaces', INITIAL_WORKSPACES))
  React.useEffect(() => save(dataKey('workspaces'), workspaces), [workspaces])
  const [jobs, setJobs] = React.useState<Job[]>(() => stored('jobs', INITIAL_JOBS))
  React.useEffect(() => save(dataKey('jobs'), jobs), [jobs])
  const [assets, setAssets] = React.useState<Asset[]>(() => stored('assets', INITIAL_ASSETS))
  React.useEffect(() => {
    save(dataKey('assets'), assets)
    keepFiles(assets)
  }, [assets])

  const managerName = USE_MOCKS ? MANAGER.name : 'Manager'
  const actorName =
    role === 'manager'
      ? managerName
      : role === 'client'
        ? ((USE_MOCKS ? DEMO_CLIENTS.find((c) => c.email === clientEmail)?.name : undefined) ?? clientEmail ?? 'Client')
        : 'Visitor'

  React.useEffect(() => {
    const bump = (j: Job) => isExpress(j) && (j.priority === 'low' || j.priority === 'medium')
    if (jobs.some(bump)) setJobs((prev) => prev.map((j) => (bump(j) ? { ...j, priority: 'high' } : j)))
  }, [jobs])

  const past = React.useRef<{ jobs: Job[]; assets: typeof assets }[]>([])
  const last = React.useRef({ jobs, assets })
  React.useEffect(() => {
    if (last.current.jobs !== jobs || last.current.assets !== assets) past.current = [...past.current.slice(-19), last.current]
    last.current = { jobs, assets }
  }, [jobs, assets])
  React.useEffect(() => { past.current = [] }, [role, session?.email])
  React.useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'z' || !(e.metaKey || e.ctrlKey) || e.shiftKey) return
      if ((e.target as HTMLElement).closest('input,textarea,[contenteditable]')) return
      const prev = past.current.pop()
      if (!prev) return
      e.preventDefault()
      last.current = prev
      setJobs(prev.jobs)
      setAssets(prev.assets)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  const projects = useAllProjects()
  const accessFor = React.useCallback(
    (ws: Workspace) => workspaceAccess(role, clientEmail, ws, projectsOf(projects, ws.id)),
    [role, clientEmail, projects]
  )
  const accessForProject = React.useCallback(
    (ws: Workspace, projectId: string): Access => {
      const p = projectsOf(projects, ws.id).find((x) => x.id === projectId)
      return p ? projectAccess(role, clientEmail, ws, p) : role === 'manager' ? 'manage' : 'none'
    },
    [role, clientEmail, projects]
  )

  const visibleWorkspaces = React.useMemo(
    () =>
      workspaces.filter((ws) => {
        const a = accessFor(ws)
        return a === 'manage' || a === 'view' || a === 'contribute'
      }),
    [workspaces, accessFor]
  )

  /** Jobs and files the current viewer can see, by the sharing of each job's project. */
  const seenJobs = React.useMemo(() => {
    if (role === 'manager') return jobs
    return jobs.filter((j) => {
      const ws = workspaces.find((w) => w.id === j.workspaceId)
      const a = ws && accessForProject(ws, j.projectId ?? generalId(ws.id))
      return a === 'view' || a === 'contribute'
    })
  }, [role, jobs, workspaces, accessForProject])
  const seenAssets = React.useMemo(() => {
    if (role === 'manager') return assets
    const ids = new Set(seenJobs.map((j) => j.id))
    const linked = new Set(seenJobs.flatMap((j) => j.assetIds))
    const contributes = new Set(workspaces.filter((w) => accessFor(w) === 'contribute').map((w) => w.id))
    return assets.filter((a) => linked.has(a.id) || (a.jobId ? ids.has(a.jobId) : contributes.has(a.workspaceId)))
  }, [role, assets, seenJobs, workspaces, accessFor])

  const log = React.useCallback(
    (text: string): ActivityEntry => ({ id: uid('act'), at: new Date().toISOString(), by: actorName, text }),
    [actorName]
  )

  const mutateJob = React.useCallback((id: string, fn: (j: Job) => Job) => {
    setJobs((prev) => prev.map((j) => (j.id === id ? { ...fn(j), updatedAt: new Date().toISOString() } : j)))
  }, [])

  const value: StoreValue = {
    role,
    viewAs: (next, email) => {
      if (!session || (next !== 'public' && !allowed.includes(next))) return
      setView({ role: next, email })
    },
    allowedViews: allowed,
    session,
    clientEmail,
    signIn: (s) => { setView({ role: 'manager' }); auth.signIn(s) },
    signOut: async () => { await auth.signOut(); setView({ role: 'manager' }) },
    actorName,
    workspaces,
    jobs: seenJobs,
    assets: seenAssets,
    allJobs: jobs,
    allAssets: assets,
    accessFor,
    accessForProject,
    visibleWorkspaces,

    createWorkspace: (input) => {
      const ws: Workspace = {
        id: uid('ws'),
        key: input.key.toUpperCase(),
        name: input.name,
        client: input.client,
        description: '',
        defaultRevisionLimit: input.defaultRevisionLimit,
        sharing: { visibility: 'private', token: newToken(), revoked: false, invites: [] },
        nextJobNumber: 1,
        createdAt: new Date().toISOString(),
      }
      setWorkspaces((prev) => [ws, ...prev])
      return ws
    },

    updateWorkspace: (id, patch) =>
      setWorkspaces((prev) => prev.map((w) => (w.id === id ? { ...w, ...patch } : w))),

    createJobs: (wsId, drafts) => {
      const ws = workspaces.find((w) => w.id === wsId)
      if (!ws || drafts.length === 0) return []
      const isClient = role !== 'manager'
      const now = new Date().toISOString()
      // A client's request goes to a project they are invited to.
      const projectId = isClient ? projectsOf(projects, wsId).find((p) => accessForProject(ws, p.id) === 'contribute')?.id : undefined
      const created: Job[] = drafts.map((d, i) => ({
        id: uid('job'),
        workspaceId: wsId,
        projectId,
        key: `${ws.key}-${ws.nextJobNumber + i}`,
        title: d.title.trim() || 'Untitled job',
        description: d.description,
        status: isClient ? 'requested' : 'todo',
        priority: d.priority,
        type: d.type,
        dueDate: d.dueDate,
        createdBy: actorName,
        createdByRole: role,
        createdAt: now,
        updatedAt: now,
        assignee: isClient ? undefined : managerName,
        revision: 0,
        limitOverride: null,
        extraGranted: 0,
        assetIds: d.assetIds,
        revisions: [],
        activity: [log(isClient ? 'requested this job' : 'created this job')],
      }))
      setJobs((prev) => [...created, ...prev])
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === wsId ? { ...w, nextJobNumber: w.nextJobNumber + drafts.length } : w))
      )
      return created
    },

    duplicateJobs: (ids, includeAssets) => {
      const sources = jobs.filter((j) => ids.includes(j.id))
      const counters = new Map<string, number>()
      const now = new Date().toISOString()
      const created = sources.map((src) => {
        const ws = workspaces.find((w) => w.id === src.workspaceId)!
        const offset = counters.get(ws.id) ?? 0
        counters.set(ws.id, offset + 1)
        const job: Job = {
          ...src,
          id: uid('job'),
          key: `${ws.key}-${ws.nextJobNumber + offset}`,
          title: `${src.title} (copy)`,
          status: 'todo',
          revision: 0,
          limitOverride: null,
          extraGranted: 0,
          extraRequest: undefined,
          requestDecision: undefined,
          createdBy: actorName,
          createdByRole: role,
          createdAt: now,
          updatedAt: now,
          assignee: managerName,
          assetIds: includeAssets
            ? src.assetIds.filter((aid) => assets.find((a) => a.id === aid)?.scope !== 'deliverable')
            : [],
          revisions: [],
          activity: [log(`duplicated this job from ${src.key}${includeAssets ? ' with asset links' : ''}`)],
        }
        return job
      })
      setJobs((prev) => [...created, ...prev])
      setWorkspaces((prev) =>
        prev.map((w) => (counters.has(w.id) ? { ...w, nextJobNumber: w.nextJobNumber + counters.get(w.id)! } : w))
      )
      return created
    },

    setStatus: (ids, status) =>
      setJobs((prev) =>
        prev.map((j) =>
          ids.includes(j.id) && j.status !== status
            ? {
                ...j,
                status,
                updatedAt: new Date().toISOString(),
                activity: [log(`changed status from ${STATUS_LABEL[j.status]} to ${STATUS_LABEL[status]}`), ...j.activity],
              }
            : j
        )
      ),

    updateJob: (id, patch, text) =>
      mutateJob(id, (j) => ({ ...j, ...patch, activity: text ? [log(text), ...j.activity] : j.activity })),

    addAssets: (list) => setAssets((prev) => [...list, ...prev]),

    linkAssets: (jobId, ids) =>
      mutateJob(jobId, (j) => {
        const fresh = ids.filter((id) => !j.assetIds.includes(id))
        if (!fresh.length) return j
        return {
          ...j,
          assetIds: [...j.assetIds, ...fresh],
          activity: [log(`attached ${fresh.length} ${fresh.length === 1 ? 'asset' : 'assets'}`), ...j.activity],
        }
      }),

    unlinkAsset: (jobId, assetId) =>
      mutateJob(jobId, (j) => ({ ...j, assetIds: j.assetIds.filter((a) => a !== assetId) })),

    deleteAssets: (ids) => {
      if (role !== 'manager') return
      const gone = new Set(ids)
      setAssets((prev) => prev.filter((a) => !gone.has(a.id)))
      setJobs((prev) => prev.map((j) => (j.assetIds.some((id) => gone.has(id)) ? { ...j, assetIds: j.assetIds.filter((id) => !gone.has(id)) } : j)))
    },

    submitRevision: (jobId, fileIds, note) =>
      mutateJob(jobId, (j) => {
        const number = j.revision + 1
        return {
          ...j,
          revision: number,
          status: 'for_review',
          extraRequest: j.extraRequest?.status === 'pending' ? j.extraRequest : undefined,
          revisions: [
            ...j.revisions,
            { number, submittedAt: new Date().toISOString(), submittedBy: actorName, fileIds, note },
          ],
          activity: [log(`submitted Rev ${number} for review with ${fileIds.length} ${fileIds.length === 1 ? 'file' : 'files'}`), ...j.activity],
        }
      }),

    approve: (jobId) =>
      mutateJob(jobId, (j) => ({
        ...j,
        status: 'approved',
        revisions: j.revisions.map((r) =>
          r.number === j.revision ? { ...r, decision: { type: 'approved', by: actorName, at: new Date().toISOString() } } : r
        ),
        activity: [log(`approved Rev ${j.revision}`), ...j.activity],
      })),

    requestChanges: (jobId, note) =>
      mutateJob(jobId, (j) => {
        const ws = workspaces.find((w) => w.id === j.workspaceId)
        if (ws && atRevisionLimit(j, ws)) return j
        return {
          ...j,
          status: 'changes_requested',
          revisions: j.revisions.map((r) =>
            r.number === j.revision
              ? { ...r, decision: { type: 'changes_requested', by: actorName, at: new Date().toISOString(), note } }
              : r
          ),
          activity: [log(`requested changes on Rev ${j.revision}: "${note}"`), ...j.activity],
        }
      }),

    requestExtraRevision: (jobId, note) =>
      mutateJob(jobId, (j) => ({
        ...j,
        extraRequest: { by: actorName, at: new Date().toISOString(), note, status: 'pending' },
        activity: [log(`asked for an extra revision: "${note}"`), ...j.activity],
      })),

    resolveExtraRevision: (jobId, grant) =>
      mutateJob(jobId, (j) =>
        j.extraRequest
          ? {
              ...j,
              extraGranted: grant ? j.extraGranted + 1 : j.extraGranted,
              extraRequest: { ...j.extraRequest, status: grant ? 'granted' : 'declined' },
              activity: [log(grant ? 'granted 1 extra revision' : 'declined the extra revision request'), ...j.activity],
            }
          : j
      ),

    resolveJobRequest: (jobId, accept) =>
      mutateJob(jobId, (j) => ({
        ...j,
        status: accept ? 'todo' : j.status,
        assignee: accept ? managerName : j.assignee,
        requestDecision: accept ? 'accepted' : 'declined',
        activity: [log(accept ? 'approved this job request' : 'declined this job request'), ...j.activity],
      })),

    setLimitOverride: (jobId, override) =>
      mutateJob(jobId, (j) => ({
        ...j,
        limitOverride: override,
        activity: [
          log(
            override === null
              ? 'removed the revision limit exemption'
              : override.type === 'unlimited'
                ? 'set revisions to unlimited (exemption)'
                : `set the revision limit to ${override.value} (exemption)`
          ),
          ...j.activity,
        ],
      })),
  }

  // Do not flash the visitor view while a saved sign-in is still being read.
  if (auth.session === undefined) return null
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const ctx = React.useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside StoreProvider')
  return ctx
}

export function useWorkspaceJobs(wsId: string) {
  const { jobs } = useStore()
  return React.useMemo(() => jobs.filter((j) => j.workspaceId === wsId), [jobs, wsId])
}
