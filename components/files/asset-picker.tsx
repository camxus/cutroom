'use client'

import * as React from 'react'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { FileIcon } from './file-visuals'
import type { Asset } from '@/lib/types'

export function AssetChecklist({
  assets,
  selected,
  onChange,
  idPrefix,
}: {
  assets: Asset[]
  selected: string[]
  onChange: (ids: string[]) => void
  idPrefix: string
}) {
  const [q, setQ] = React.useState('')
  const [activeId, setActive] = React.useState<string>()
  const active = assets.find((a) => a.id === activeId) ?? assets[0]
  const added = !!active && selected.includes(active.id)
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id])
  const list = assets.filter((a) => `${a.name} ${a.category ?? ''}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="grid w-full gap-2 sm:w-[34rem] sm:max-w-full sm:grid-cols-2">
      <div className="flex h-80 min-w-0 flex-col gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search master bucket"
          aria-label="Search master bucket"
          className="pl-8"
        />
      </div>
      <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-[3px] border">
        {list.length === 0 && <li className="p-3 text-sm text-muted-foreground">No matching assets</li>}
        {list.map((a) => {
          const id = `${idPrefix}-${a.id}`
          return (
            <li key={a.id} onMouseEnter={() => setActive(a.id)} onFocus={() => setActive(a.id)} className="flex items-center gap-2 border-b px-2 py-1.5 last:border-b-0 hover:bg-secondary">
              <Checkbox
                id={id}
                checked={selected.includes(a.id)}
                onCheckedChange={(v) => onChange(v ? [...selected, a.id] : selected.filter((s) => s !== a.id))}
              />
              <label htmlFor={id} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm">
                <FileIcon asset={a} />
                <span className="truncate">{a.name}</span>
                {a.category && <span className="ml-auto shrink-0 text-xs text-muted-foreground">{a.category}</span>}
              </label>
            </li>
          )
        })}
      </ul>
      </div>
      {active && (
        <div className="flex h-80 min-w-0 flex-col gap-2 rounded-[3px] border p-2 text-sm">
          <div className="min-h-0 flex-1 overflow-auto bg-secondary">
            {active.kind === 'video' ? (
              <video key={active.id} src={active.url} poster={active.poster} controls muted preload="none" className="size-full object-contain" />
            ) : active.kind === 'photo' ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={active.url} alt={active.name} className="size-full object-contain" />
            ) : (
              <p className="p-2 whitespace-pre-wrap">{active.excerpt ?? active.url}</p>
            )}
          </div>
          <p className="truncate font-medium" title={active.name}>{active.name}</p>
          <p className="text-xs text-muted-foreground">
            {[active.kind, active.sizeBytes && `${Math.round(active.sizeBytes / 1e6)} MB`, active.durationSec && `${active.durationSec}s`, active.uploadedAt.slice(0, 10)].filter(Boolean).join(', ')}
          </p>
          <Button type="button" variant={added ? 'outline' : 'default'} className="w-full" onClick={() => toggle(active.id)}>
            {added ? 'Added ✓ (remove)' : 'Add asset to this request'}
          </Button>
        </div>
      )}
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1 sm:col-span-2">
          <span className="text-xs text-muted-foreground">{selected.length} added</span>
          {assets.filter((a) => selected.includes(a.id)).map((a) => (
            <Button key={a.id} type="button" size="sm" variant="outline" onClick={() => toggle(a.id)} aria-label={`Remove ${a.name}`} title={a.name} className="max-w-56"><span className="truncate">{a.name}</span> ✕</Button>
          ))}
        </div>
      )}
    </div>
  )
}
