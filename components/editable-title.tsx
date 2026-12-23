'use client'
import * as React from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function EditableTitle({
  value,
  canEdit,
  onSave,
  label = 'Title',
  placeholder = 'Add a title',
  emptyText = 'Untitled',
  className = 'text-sm font-medium',
}: {
  value: string
  canEdit: boolean
  onSave: (v: string) => void
  label?: string
  placeholder?: string
  emptyText?: string
  className?: string
}) {
  const [draft, setDraft] = React.useState<string | null>(null)

  if (draft !== null) {
    return (
      <form
        className="flex min-w-0 flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          const next = draft.trim()
          if (!next) {
            setDraft(null)
            return
          }
          onSave(next)
          setDraft(null)
        }}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setDraft(null) } }}
      >
        <Input autoFocus aria-label={label} value={draft} onChange={(e) => setDraft(e.target.value)} onFocus={(e) => e.currentTarget.select()} className={className} />
        <Button size="sm" type="submit">Save</Button>
        <Button size="sm" type="button" variant="ghost" onClick={() => setDraft(null)}>Discard</Button>
      </form>
    )
  }

  const edit = () => { if (canEdit && !window.getSelection()?.toString()) setDraft(value) }
  return (
    <div
      role={canEdit ? 'button' : undefined}
      tabIndex={canEdit ? 0 : undefined}
      onClick={edit}
      onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); edit() } }}
      className={`-mx-2 rounded-[3px] px-2 py-1 ${className} break-words ${canEdit ? 'cursor-text hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring' : ''}`}
    >
      {value || <span className="text-muted-foreground">{canEdit ? placeholder : emptyText}</span>}
    </div>
  )
}