'use client'
import { AppDialog } from '@/components/app-dialog'
import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useProjectActions, useProjects } from '@/hooks/api/use-projects'
import type { Project } from '@/lib/types'

const PARTS = { description: 'Description', notes: 'Notes', pricing: 'Currency, rate and downpayment amount', delivery: 'Default delivery times' }
type Part = keyof typeof PARTS

export function DuplicateProjectDialog({ wsId, project }: { wsId: string; project: Project }) {
  const router = useRouter()
  const { projects } = useProjects(wsId)
  const { create: createProject } = useProjectActions()
  const [open, setOpen] = React.useState(false)
  const [step, setStep] = React.useState(1)
  const [name, setName] = React.useState('')
  const [parts, setParts] = React.useState<Part[]>([])
  const toggle = (o: boolean) => {
    setOpen(o)
    if (o) { setStep(1); setName(`${project.name} (copy)`); setParts(Object.keys(PARTS) as Part[]) }
  }
  const create = async () => {
    const has = (k: Part) => parts.includes(k)
    const made = createProject(wsId, {
      name: name.trim(), number: Math.max(...projects.map((p) => p.number)) + 1,
      description: has('description') ? project.description : '', notes: has('notes') ? project.notes : '',
      rate: has('pricing') ? project.rate : 500, downpayment: has('pricing') ? project.downpayment : 0,
      currency: has('pricing') ? project.currency : undefined, typePrices: has('pricing') ? project.typePrices : {}, 
      delivery: has('delivery') ? project.delivery : undefined, downpaymentPaid: false, paid: false, updates: [],
    })
    setOpen(false)
    const id = await made
    if (!id) return
    toast.success('Project duplicated')
    router.push(`/project?ws=${wsId}&id=${id}`)
  }
  return (
    <>
      <Button variant="outline" onClick={() => toggle(true)}>Duplicate</Button>
      <AppDialog open={open} onOpenChange={toggle}>
      
      
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (step < 3) setStep(step + 1); else create() }}>
          <DialogHeader>
            <DialogTitle>Duplicate project</DialogTitle>
            <DialogDescription>Step {step} of 3: {['Name', 'What to copy', 'Review'][step - 1]}</DialogDescription>
          </DialogHeader>
          {step === 1 && <Input autoFocus aria-label="New project name" value={name} onChange={(e) => setName(e.target.value)} />}
          {step === 2 && Object.entries(PARTS).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <Checkbox checked={parts.includes(k as Part)} onCheckedChange={(v) => setParts(v ? [...parts, k as Part] : parts.filter((x) => x !== k))} />{label}
            </label>
          ))}
          {step === 3 && (
            <p className="text-sm"><b>{name}</b> will copy: {parts.map((k) => PARTS[k].toLowerCase()).join(', ') || 'nothing but the name'}. No jobs, updates or payments are copied.</p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => (step === 1 ? setOpen(false) : setStep(step - 1))}>{step === 1 ? 'Cancel' : 'Back'}</Button>
            <Button type="submit" disabled={!name.trim()}>{step === 3 ? 'Create duplicate' : 'Next'}</Button>
          </DialogFooter>
        </form>
      </AppDialog>
    </>
  )
}
