'use client'
import * as React from 'react'
import { useDialog } from '@/hooks/use-dialog'

const Body = ({ node }: { node: React.ReactNode }) => <div className="flex min-h-full flex-col gap-4 p-px">{node}</div>

interface Props { open: boolean; onOpenChange: (open: boolean) => void; className?: string; showCloseButton?: boolean; children: React.ReactNode }

/** A state-driven dialog, shown through useDialog so it joins the shared stack. */
export function AppDialog({ open, onOpenChange, className, showCloseButton, children }: Props) {
  const { show, hide, update } = useDialog()
  const id = React.useRef<string | null>(null)
  const options = { content: Body, contentProps: { node: children }, containerProps: { className }, showCloseButton, onDismiss: () => onOpenChange(false) }
  const latest = React.useRef(options)
  latest.current = options
  React.useLayoutEffect(() => {
    if (!open) return
    const shown = show(latest.current)
    id.current = shown
    return () => { id.current = null; hide(shown) }
  }, [open, show, hide])
  // Layout effect keeps controlled inputs in step, so the caret does not jump.
  React.useLayoutEffect(() => { if (open && id.current) update(id.current, latest.current) })
  return null
}
