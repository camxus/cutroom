'use client'
import * as React from 'react'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'

/** Asks before something that cannot be undone. With `typeToConfirm`, the name has to be typed first. */
export function ConfirmDialog({ open, onClose, title, description, action, onConfirm, typeToConfirm, destructive }: {
  open: boolean; onClose: () => void; title: string; description: string; action: string; onConfirm: () => void; typeToConfirm?: string; destructive?: boolean
}) {
  const [typed, setTyped] = React.useState('')
  const close = () => { setTyped(''); onClose() }
  const ready = typeToConfirm === undefined || typed.trim() === typeToConfirm.trim()
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && close()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {typeToConfirm !== undefined && (
          <label className="flex flex-col gap-1.5 text-sm">
            <span>Type <strong className="[overflow-wrap:anywhere]">{typeToConfirm}</strong> to confirm</span>
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </label>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant={destructive ? 'destructive' : 'default'} disabled={!ready} onClick={() => { onConfirm(); close() }}>{action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
