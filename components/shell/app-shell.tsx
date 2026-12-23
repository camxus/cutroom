'use client'

import * as React from 'react'
import { PageLoader, SharedProjects } from '@/components/extras'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { ChevronRight, Clapperboard, LayoutGrid, Menu } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { useRole } from '@/hooks/api/use-access'
import { useWorkspaces } from '@/hooks/api/use-workspaces'
import { PreviewPane } from '@/components/preview/preview-pane'
import { HeaderMenu } from '@/components/activity/header-menu'
import { RoleSwitcher } from './role-switcher'
import { cn } from '@/lib/utils'

export interface Crumb {
  label: string
  href?: string
}

function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
          <nav aria-label="Breadcrumb" className="min-w-0">
            <ol className="flex min-w-0 items-center gap-1 text-sm">
              {crumbs.map((c, i) => {
                const last = i === crumbs.length - 1
                return (
                  <li key={`${c.label}-${i}`} className={cn('flex min-w-0 items-center gap-1', !last && 'hidden sm:flex')}>
                    {c.href && !last ? (
                      <Link href={c.href} className="truncate rounded-[3px] text-muted-foreground hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none">
                        {c.label}
                      </Link>
                    ) : (
                      <span aria-current={last ? 'page' : undefined} className="truncate font-medium">
                        {c.label}
                      </span>
                    )}
                    {!last && <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
                  </li>
                )
              })}
            </ol>
          </nav>
  )
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { role } = useRole()
  const { workspaces: visibleWorkspaces } = useWorkspaces()
  const pathname = usePathname()
  const query = useSearchParams()

  return (
    <nav aria-label="Workspaces" className="flex h-full flex-col">
      <div className="traffic flex h-12 items-center gap-2 border-b px-4">
        <span className="flex size-6 items-center justify-center rounded-[3px] bg-primary text-primary-foreground">
          <Clapperboard className="size-3.5" aria-hidden="true" />
        </span>
        <span className="text-sm font-semibold tracking-tight">cutONE</span>
      </div>
      <div className="flex flex-col gap-0.5 p-2">
        <Link
          href="/"
          onClick={onNavigate}
          aria-current={pathname === '/' ? 'page' : undefined}
          className={cn(
            'flex h-8 items-center gap-2 rounded-[3px] px-2 text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none',
            pathname === '/' && 'bg-sidebar-accent text-primary'
          )}
        >
          <LayoutGrid className="size-4" aria-hidden="true" />
          All workspaces
        </Link>
      </div>
      <p className="px-4 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        {role === 'manager' ? 'Workspaces' : role === 'client' ? 'Shared with you' : 'Public'}
      </p>
      <ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-4">
        {visibleWorkspaces.length === 0 && (
          <li className="px-2 py-1 text-sm text-muted-foreground">No workspaces available</li>
        )}
        {visibleWorkspaces.map((ws) => {
          const active = query.get('ws') === ws.id
          return (
            <li key={ws.id}>
              <Link
                href={`/w?ws=${ws.id}`}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-8 items-center gap-2 rounded-[3px] px-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none',
                  active && 'bg-sidebar-accent font-medium text-primary'
                )}
              >
                <span className="flex size-5 shrink-0 items-center justify-center rounded-[3px] bg-secondary font-mono text-[9px] font-semibold text-muted-foreground">
                  {ws.key}
                </span>
                <span className="truncate">{ws.client}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    <SharedProjects onNavigate={onNavigate} />
      </nav>
  )
}

type Slots = { crumbs: HTMLElement | null; actions: HTMLElement | null }
const SlotContext = React.createContext<Slots>({ crumbs: null, actions: null })

/** Used by each page: fills the persistent header without remounting the shell. */
export function AppShell({ crumbs, children, actions }: { crumbs: Crumb[]; children: React.ReactNode; actions?: React.ReactNode }) {
  const slots = React.useContext(SlotContext)
  return (
    <>
      {slots.crumbs && createPortal(<Breadcrumbs crumbs={crumbs} />, slots.crumbs)}
      {slots.actions && createPortal(actions, slots.actions)}
      {children}
    </>
  )
}

/** Rendered once in app/layout.tsx. */
export function ShellFrame({ children }: { children: React.ReactNode }) {
  const [crumbsEl, setCrumbsEl] = React.useState<HTMLElement | null>(null)
  const [actionsEl, setActionsEl] = React.useState<HTMLElement | null>(null)
  const slots = React.useMemo(() => ({ crumbs: crumbsEl, actions: actionsEl }), [crumbsEl, actionsEl])
  const pathname = usePathname()
  React.useEffect(() => { document.getElementById('main')?.scrollTo(0, 0) }, [pathname])
  const [navOpen, setNavOpen] = React.useState(false)

  const main = (
    <main id="main" className="h-full min-h-0 overflow-y-auto">
      <SlotContext.Provider value={slots}><PageLoader>{children}</PageLoader></SlotContext.Provider>
    </main>
  )

  return (
    <div className="app-in flex h-dvh overflow-hidden bg-background text-foreground">
      <a
        href="#main"
        className="sr-only z-50 rounded-[3px] bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <aside className="sidebar hidden w-60 shrink-0 border-r bg-sidebar md:block">
        <SidebarNav />
      </aside>
      <Sheet open={navOpen} onOpenChange={setNavOpen}>
        <SheetContent side="left" className="w-64 bg-sidebar p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SidebarNav onNavigate={() => setNavOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col bg-background">
        <header className="glass flex h-12 shrink-0 items-center gap-2 border-b bg-card px-3 md:px-4">
          <Button variant="ghost" size="icon-sm" className="md:hidden" onClick={() => setNavOpen(true)} aria-label="Open navigation">
            <Menu />
          </Button>
          <div ref={setCrumbsEl} className="min-w-0 flex-1" />
          <div ref={setActionsEl} className="contents" />
          <HeaderMenu />
          <RoleSwitcher />
        </header>

        <div className="min-h-0 flex-1">
          {main}
        </div>
      </div>

      <PreviewPane />
    </div>
  )
}
