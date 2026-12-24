'use client'

import * as React from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSession } from '@/hooks/api/use-auth'
import { useBilling } from '@/hooks/api/use-workspaces'
import type { Billing } from '@/lib/types'
import { useJobs } from '@/hooks/api/use-jobs'
import { useUpdateWorkspace } from '@/hooks/api/use-workspaces'
import type { Workspace } from '@/lib/types'
import { toast } from 'sonner'

function InvoiceDetails({ wsId }: { wsId: string }) {
  const { billing, save } = useBilling(wsId)
  // The form appears once the saved details have loaded, so it can never overwrite them with blanks.
  if (!billing) return null
  return <BillingForm saved={billing} save={save} />
}

function BillingForm({ saved, save }: { saved: Billing; save: (b: Billing) => Promise<unknown> }) {
  const [v, setV] = React.useState(saved)
  return (
    <form className="flex max-w-xl flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(v).then((ok) => ok !== undefined && toast.success('Invoice details saved')) }}>
      <h2 className="text-base font-semibold">Invoice details</h2>
      {([['name', 'Business name'], ['address', 'Business address'], ['email', 'Billing email'], ['payment', 'Payment instructions']] as const).map(([k, label]) => (
        <div key={k} className="flex flex-col gap-1.5">
          <Label htmlFor={`inv-${k}`}>{label}</Label>
          <Input id={`inv-${k}`} type={k === 'email' ? 'email' : 'text'} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
        </div>
      ))}
      <Button type="submit" className="self-start">Save invoice details</Button>
    </form>
  )
}

export function SettingsPanel({ ws }: { ws: Workspace }) {
  const { session } = useSession()
  const { jobs } = useJobs()
  const updateWorkspace = useUpdateWorkspace()
  const [name, setName] = React.useState(ws.name)
  const [client, setClient] = React.useState(ws.client)
  const [description, setDescription] = React.useState(ws.description)
  const [limit, setLimit] = React.useState(String(ws.defaultRevisionLimit))
  const limitNum = Number(limit)
  const limitValid = Number.isInteger(limitNum) && limitNum >= 0 && limitNum <= 20
  const exempt = jobs.filter((j) => j.workspaceId === ws.id && j.limitOverride).length
  const dirty =
    name !== ws.name || client !== ws.client || description !== ws.description || limit !== String(ws.defaultRevisionLimit)

  return (
    <div className="flex flex-col gap-8">
    <form
      className="flex max-w-xl flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim() || !client.trim() || !limitValid) return
        updateWorkspace(ws.id, { name: name.trim(), client: client.trim(), description: description.trim(), defaultRevisionLimit: limitNum }).then((ok) => ok !== undefined && toast.success('Settings saved'))
      }}
    >
      <h2 className="text-base font-semibold">Workspace settings</h2>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="set-name">Workspace name</Label>
        <Input id="set-name" value={name} onChange={(e) => setName(e.target.value)} required aria-invalid={!name.trim()} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="set-client">Client</Label>
        <Input id="set-client" value={client} onChange={(e) => setClient(e.target.value)} required aria-invalid={!client.trim()} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="set-desc">Description</Label>
        <Input id="set-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div className="flex flex-col gap-1.5 rounded-[3px] border bg-card p-4">
        <Label htmlFor="set-limit">Default revision limit</Label>
        <p id="set-limit-hint" className="text-xs leading-relaxed text-muted-foreground">
          Maximum revisions per job before the client must ask for an extra one. Individual jobs can override this as an exemption
          {exempt ? ` (${exempt} currently do)` : ''}.
        </p>
        <Input
          id="set-limit"
          type="number"
          min={0}
          max={20}
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
          aria-invalid={!limitValid}
          aria-describedby="set-limit-hint"
          className="w-24 font-mono"
        />
        {!limitValid && <p role="alert" className="text-xs text-destructive">Enter a whole number from 1 to 20.</p>}
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={!dirty || !limitValid || !name.trim() || !client.trim()}>Save changes</Button>
        <Button
          type="button"
          variant="outline"
          disabled={!dirty}
          onClick={() => {
            setName(ws.name)
            setClient(ws.client)
            setDescription(ws.description)
            setLimit(String(ws.defaultRevisionLimit))
          }}
        >
          Reset
        </Button>
      </div>
    </form>
    {ws.ownerId === session?.id && <InvoiceDetails wsId={ws.id} />}
    </div>
  )
}
