'use client'
import { WorkspaceSharing } from '@/components/workspace/workspace-sharing'
import { ContentCalendar } from '@/components/workspace/content-calendar'

import * as React from 'react'
import { withinLimit } from '@/lib/upload-limit'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { GalleryHorizontalEnd, UploadCloud } from 'lucide-react'
import { AppShell } from '@/components/shell/app-shell'
import { AccessGate } from '@/components/shell/access-gate'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useUpdateWorkspace, useWorkspaces } from '@/hooks/api/use-workspaces'
import { useRole } from '@/hooks/api/use-access'
import { EditableTitle } from '@/components/editable-title'
import { JobsPanel } from './jobs-panel'
import { MasterBucket } from './master-bucket'
import { ProjectsPanel } from './projects-panel'
import { SettingsPanel } from './settings-panel'
import { BulkDropDialog } from './bulk-drop-dialog'
import { isVideoFile } from '@/lib/job-utils'
import { toast } from 'sonner'

const MANAGER_TABS = ['projects', 'jobs', 'calendar', 'master', 'sharing', 'settings'] as const

export function WorkspaceView({ wsId, initialTab }: { wsId: string; initialTab?: string }) {
  const { workspaces } = useWorkspaces()
  const { role } = useRole()
  const updateWorkspace = useUpdateWorkspace()
  const ws = workspaces.find((w) => w.id === wsId)
  const router = useRouter()
  const [tab, setTab] = React.useState(initialTab ?? 'projects')
  const [dragging, setDragging] = React.useState(false)
  const [dropped, setDropped] = React.useState<File[] | null>(null)
  const dragDepth = React.useRef(0)


  return (
    <AppShell
      crumbs={[{ label: 'Workspaces', href: '/' }, { label: ws?.client ?? 'Workspace' }]}
    >
      <AccessGate ws={ws}>
        {(access) => {
          if (!ws) return null
          const canContribute = access === 'contribute' || access === 'manage'
          const allowed = access === 'manage' ? (MANAGER_TABS as readonly string[]) : access === 'contribute' ? ['projects', 'jobs', 'calendar', 'master'] : ['jobs']
          const effectiveTab = allowed.includes(tab) ? tab : 'jobs'
          return (
            <div
              className="relative flex min-h-full flex-col"
              onDragEnter={(e) => {
                if (!canContribute || effectiveTab === 'master' || !e.dataTransfer.types.includes('Files')) return
                dragDepth.current += 1
                setDragging(true)
              }}
              onDragOver={(e) => {
                if (canContribute && effectiveTab !== 'master' && e.dataTransfer.types.includes('Files')) e.preventDefault()
              }}
              onDragLeave={() => {
                dragDepth.current = Math.max(0, dragDepth.current - 1)
                if (dragDepth.current === 0) setDragging(false)
              }}
              onDrop={(e) => {
                // On the Master Bucket, dropped files are uploaded there instead.
                if (!canContribute || effectiveTab === 'master') return
                e.preventDefault()
                dragDepth.current = 0
                setDragging(false)
                const files = Array.from(e.dataTransfer.files)
                const videos = files.filter(isVideoFile)
                if (videos.length === 0) {
                  toast.error('Drop video files to create jobs', {
                    description: files.length ? `${files.length} file(s) were not videos.` : undefined,
                  })
                  return
                }
                if (videos.length < files.length) {
                  toast.message(`Skipped ${files.length - videos.length} non-video file(s)`)
                }
                const allowed = withinLimit(videos)
                if (allowed.length) setDropped(allowed)
              }}
            >
              <div className="flex flex-col gap-3 border-b bg-card px-4 pt-4 md:px-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-xl font-semibold tracking-tight text-balance">
                        <EditableTitle value={ws.name} canEdit={access === 'manage'} onSave={(name) => updateWorkspace(ws.id, { name })} label="Workspace name" placeholder="Add a workspace name" emptyText="Untitled workspace" className="text-xl font-semibold tracking-tight" />
                      </h1>
                      {access === 'view' && <Badge variant="neutral">View only</Badge>}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {ws.client}
                      {ws.description ? ` · ${ws.description}` : ''}
                      {' · '}
                      <span className="font-mono">Default limit {ws.defaultRevisionLimit} revisions</span>
                    </p>
                  </div>
                  <Button variant="outline" render={<Link href={`/deliverables?ws=${ws.id}`} />} nativeButton={false}>
                    <GalleryHorizontalEnd aria-hidden="true" />
                    View all deliverables
                  </Button>
                </div>
                {canContribute ? (
                  <Tabs
                    value={effectiveTab}
                    onValueChange={(v) => {
                      setTab(String(v))
                      router.replace(`/w?ws=${ws.id}${v === 'projects' ? '' : `&tab=${v}`}`, { scroll: false })
                    }}
                  >
                    <TabsList variant="line" className="-mb-px w-full justify-start overflow-x-auto [&>[role=tab]]:flex-none">
                      <TabsTrigger value="projects">Projects</TabsTrigger>
                      <TabsTrigger value="jobs">Jobs</TabsTrigger>
                      <TabsTrigger value="calendar">Calendar</TabsTrigger>
                      <TabsTrigger value="master" className="ml-auto">Master Bucket</TabsTrigger>
                      {access === 'manage' && <TabsTrigger value="sharing">Sharing</TabsTrigger>}
                      {access === 'manage' && <TabsTrigger value="settings">Settings</TabsTrigger>}
                    </TabsList>
                    <TabsContent value="jobs" className="hidden" />
                  </Tabs>
                ) : (
                  <div className="h-2" />
                )}
              </div>

              <div className="flex-1 p-4 md:p-6">
                {effectiveTab === 'jobs' && <JobsPanel ws={ws} access={access} />}
                {effectiveTab === 'calendar' && <ContentCalendar ws={ws} />}
                {effectiveTab === 'projects' && <ProjectsPanel ws={ws} manage={access === 'manage'} />}
                {effectiveTab === 'master' && <MasterBucket ws={ws} manage={access === 'manage'} />}
                {effectiveTab === 'sharing' && <WorkspaceSharing ws={ws} />}
                {effectiveTab === 'settings' && <SettingsPanel ws={ws} />}
              </div>

              {dragging && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-2 z-20 flex flex-col items-center justify-center gap-2 rounded-[3px] border-2 border-dashed border-primary bg-info-subtle/90"
                >
                  <UploadCloud className="size-8 text-primary" />
                  <p className="font-semibold text-primary">
                    Drop videos to create {role === 'manager' ? 'jobs' : 'job requests'}
                  </p>
                </div>
              )}

              <BulkDropDialog ws={ws} files={dropped} onClose={() => setDropped(null)} />
            </div>
          )
        }}
      </AccessGate>
    </AppShell>
  )
}
