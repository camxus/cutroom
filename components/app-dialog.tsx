'use client'
import * as React from 'react'
import { useDialog } from '@/hooks/use-dialog'

// `fill` gives the content the dialog's exact height, so it can fit media inside instead of growing past it.
const Body = ({ node, fill }: { node: React.ReactNode; fill?: boolean }) => <div className={`flex flex-col gap-4 p-px ${fill ? 'h-full' : 'min-h-full'}`}>{node}</div>

interface Props { open: boolean; onOpenChange: (open: boolean) => void; className?: string; showCloseButton?: boolean; fill?: boolean; children: React.ReactNode }

/** A state-driven dialog, shown through useDialog so it joins the shared stack. */
export function AppDialog({ open, onOpenChange, className, showCloseButton, fill, children }: Props) {
  const { show, hide, update } = useDialog()
  const id = React.useRef<string | null>(null)
  const options = { content: Body, contentProps: { node: children, fill }, containerProps: { className }, showCloseButton, onDismiss: () => onOpenChange(false) }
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
