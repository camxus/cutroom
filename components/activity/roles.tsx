'use client'
import * as React from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { load, save } from '@/lib/persist'

const ROLES = [['video_editor', 'Video editor'], ['manager', 'Manager'], ['client', 'Client']] as const

/** All video editors are managers. */
export const withManager = (roles: string[]) => (roles.includes('video_editor') && !roles.includes('manager') ? [...roles, 'manager'] : roles)

export function RoleChecks({ value, onChange }: { value: string[]; onChange: (roles: string[]) => void }) {
  const roles = withManager(value)
  const editor = roles.includes('video_editor')
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-semibold">I am a (choose all that apply)</legend>
      {ROLES.map(([id, name]) => (
        <label key={id} className="flex items-center gap-2 rounded-[3px] border p-3 text-sm">
          <Checkbox checked={roles.includes(id)} disabled={editor && id === 'manager'} onCheckedChange={(v) => onChange(v ? [...roles, id] : roles.filter((r) => r !== id))} />
          {name}
        </label>
      ))}
    </fieldset>
  )
}

export function RoleSelect({ label, onDone }: { label: string; onDone?: (roles: string[]) => void }) {
  const [picked, setRoles] = React.useState<string[]>(() => load('roles', []))
  const roles = withManager(picked)
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save('roles', roles); onDone?.(roles) }}>
      <RoleChecks value={picked} onChange={setRoles} />
      <Button type="submit" className="self-start" disabled={!roles.length}>{label}</Button>
    </form>
  )
}
