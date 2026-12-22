'use client'
import * as React from 'react'
import { record, type Audience } from '@/lib/activity'
import { useAllBilling, useAllProjects } from '@/lib/projects'
import { useAllComments } from '@/components/preview/video-comments'
import { useStore } from '@/lib/store'

/** Calls back for each added, removed or changed item after the first render. */
function useChanges<T extends { id: string }>(list: T[], on: (now?: T, was?: T) => void) {
  const prev = React.useRef(list)
  React.useEffect(() => {
    const before = new Map(prev.current.map((x) => [x.id, x]))
    prev.current = list
    for (const x of list) { const was = before.get(x.id); before.delete(x.id); if (was !== x) on(x, was) }
    for (const x of before.values()) on(undefined, x)
  }, [list]) // eslint-disable-line react-hooks/exhaustive-deps
}
const differs = <T extends object>(a: T, b: T, skip: string[] = []) =>
  Object.keys({ ...a, ...b }).some((k) => !skip.includes(k) && JSON.stringify(a[k as keyof T]) !== JSON.stringify(b[k as keyof T]))

export function ActivityRecorder() {
  const { allJobs: jobs, allAssets: assets, workspaces, actorName } = useStore()
  const add = (workspaceId: string, type: string, entity: string, text: string, href: string, audience: Audience = 'all', extra: object = {}) =>
    record({ workspaceId, type, entity, text, href, audience, actor: actorName, ...extra })
  const assetHref = (a: (typeof assets)[number]) =>
    a.scope === 'deliverable' ? `/deliverables?ws=${a.workspaceId}` : a.jobId ? `/job?ws=${a.workspaceId}&job=${a.jobId}` : `/w?ws=${a.workspaceId}&tab=master`

  useChanges(jobs, (j, was) => {
    if (!j) return was && add(was.workspaceId, 'job.removed', was.id, `removed ${was.key}`, `/w?ws=${was.workspaceId}&tab=jobs`)
    const go = (type: string, verb: string, audience?: Audience) => add(j.workspaceId, type, j.id, `${verb} · ${j.key} ${j.title}`, `/job?ws=${j.workspaceId}&job=${j.id}`, audience)
    if (!was) return j.status === 'requested' ? go('job.requested', 'requested a job', 'managers') : go('job.created', 'created a job')
    const decision = j.revisions.find((r) => r.decision && !was.revisions.find((o) => o.number === r.number)?.decision)?.decision
    if (j.revisions.length > was.revisions.length) go('revision.submitted', `submitted Rev ${j.revision}`)
    else if (decision) go(`revision.${decision.type}`, decision.type === 'approved' ? 'approved the revision' : 'requested changes')
    else if (differs({ v: j.extraRequest }, { v: was.extraRequest })) go('extra_revision.changed', `extra revision ${j.extraRequest?.status ?? 'updated'}`)
    else if (differs({ v: j.limitOverride }, { v: was.limitOverride })) go('limit.changed', 'changed the revision limit', 'managers')
    else if (j.status !== was.status) go('job.status_changed', 'changed the status')
    else if (j.projectId !== was.projectId) go('job.moved', 'moved the job')
    else if (differs(j, was, ['activity', 'updatedAt', 'assetIds'])) go('job.updated', 'updated the job')
    else if (j.assetIds.join() !== was.assetIds.join()) go('asset.linked', 'changed the job files')
  })
  useChanges(assets, (a, was) => {
    const x = a ?? was!
    if (a && was) return
    add(x.workspaceId, a ? 'asset.added' : 'asset.removed', x.id, `${a ? 'added' : 'removed'} ${x.name}`, assetHref(x), 'all', a ? { assetId: x.id } : {})
  })
  useChanges(useAllComments(), (c, was) => {
    const x = c ?? was!
    if (!c || (!was && c.id.startsWith(c.job)) || (was && !!was.resolved === !!c.resolved)) return
    const asset = assets.find((a) => a.id === x.job) ?? assets.find((a) => a.jobId === x.job && a.revision === x.rev && (a.kind === 'video' || a.kind === 'audio'))
    if (!asset) return
    const type = was ? (c.resolved ? 'resolved' : 'reopened') : c.parent ? 'replied' : 'created'
    add(asset.workspaceId, `comment.${type}`, c.id, `${was ? `${type} a comment` : c.parent ? 'replied' : 'commented'} on ${asset.name}: ${c.text}`,
      assetHref(asset), c.internal ? 'managers' : 'all', { assetId: asset.id, commentId: c.id, t: c.t ?? undefined })
  })
  useChanges(useAllProjects(), (p, was) => {
    if (!p || (!was && p.id.endsWith('-general'))) return
    const go = (type: string, verb: string) => add(p.workspaceId, type, p.id, `${verb} · ${p.name}`, `/project?ws=${p.workspaceId}&id=${p.id}`)
    if (!was) go('project.created', 'created a project')
    else if (differs({ v: p.sharing }, { v: was.sharing })) add(p.workspaceId, 'sharing.changed', p.id, `changed sharing · ${p.name}`, `/project?ws=${p.workspaceId}&id=${p.id}`, 'managers')
    else if ((p.updates?.length ?? 0) > (was.updates?.length ?? 0)) go('project.update_posted', 'posted an update')
    else if (p.paid !== was.paid || p.downpaymentPaid !== was.downpaymentPaid) go('payment.updated', 'updated payment')
    else go('project.updated', 'updated the project')
  })
  useChanges(workspaces, (w, was) => {
    if (!w || !was) return
    add(w.id, 'workspace.updated', w.id, 'updated workspace settings', `/w?ws=${w.id}&tab=settings`, 'managers')
  })
  useChanges(useAllBilling(), (b, was) => {
    if (b && b !== was) add(b.id, 'billing.updated', b.id, 'updated invoice details', `/w?ws=${b.id}&tab=settings`, 'managers')
  })
  return null
}
