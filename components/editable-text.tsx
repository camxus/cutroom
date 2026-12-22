'use client'
import * as React from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Stamped } from '@/components/stamped'

export function EditableText({
  value,
  canEdit,
  onSave,
  jobId,
  label = 'Text',
  placeholder,
  emptyText = 'No description.',
  className = 'text-sm leading-relaxed',
}: {
  value: string
  canEdit: boolean
  onSave: (v: string) => void
  jobId?: string
  label?: string
  placeholder?: string
  emptyText?: string
  className?: string
}) {
  const [draft, setDraft] = React.useState<string | null>(null)
  if (draft !== null) return (
    <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); onSave(draft.trim()); setDraft(null) }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setDraft(null) } }}>
      <Textarea autoFocus aria-label={label} placeholder={placeholder} value={draft} onChange={(e) => setDraft(e.target.value)} />
      <div className="flex gap-2"><Button size="sm" type="submit">Save</Button><Button size="sm" type="button" variant="ghost" onClick={() => setDraft(null)}>Discard</Button></div>
    </form>
  )
  const edit = () => { if (canEdit && !window.getSelection()?.toString()) setDraft(value) }
  return (
    <div role={canEdit ? 'button' : undefined} tabIndex={canEdit ? 0 : undefined} onClick={edit}
      onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); edit() } }}
      className={`-mx-2 rounded-[3px] px-2 py-1 ${className} break-words whitespace-pre-line ${canEdit ? 'cursor-text hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring' : ''}`}>
      {value ? <Stamped text={value} jobId={jobId} /> : <span className="text-muted-foreground">{canEdit ? (placeholder ?? 'Add a description') : emptyText}</span>}
    </div>
  )
}
