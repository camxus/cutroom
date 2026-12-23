'use client'
import { AppDialog } from '@/components/app-dialog'

import * as React from 'react'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { detectLinkProvider } from '@/lib/job-utils'
import { isValidUrl } from '@/lib/api/assetsApi'

export function AddLinkDialog({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  onAdd: (links: { url: string; name: string }[]) => void
}) {
  const [text, setText] = React.useState('')
  const [name, setName] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (open) {
      setText('')
      setName('')
      setError(null)
    }
  }, [open])

  const urls = text.split(/\s+/).map((s) => s.trim()).filter(Boolean)

  return (
    <AppDialog open={open} onOpenChange={onOpenChange} className="sm:max-w-lg">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            const bad = urls.filter((u) => !isValidUrl(u))
            if (urls.length === 0) return setError('Paste at least one link.')
            if (bad.length) return setError(`Not a valid URL: ${bad[0]}`)
            onAdd(urls.map((u) => ({ url: u, name: urls.length === 1 ? name : '' })))
            onOpenChange(false)
          }}
        >
          <DialogHeader>
            <DialogTitle>Paste links</DialogTitle>
            <DialogDescription>Google Drive, Dropbox, Frame.io, YouTube, Vimeo or any URL. One per line.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="links">Links</Label>
            <textarea
              id="links"
              rows={4}
              value={text}
              onChange={(e) => { setText(e.target.value); setError(null) }}
              placeholder="https://drive.google.com/…"
              aria-invalid={!!error}
              aria-describedby={error ? 'links-error' : undefined}
              className="w-full rounded-[3px] border-2 border-input bg-background px-2 py-1.5 font-mono text-sm focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none aria-invalid:border-destructive"
            />
            {urls.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {urls.length} link{urls.length === 1 ? '' : 's'} · {Array.from(new Set(urls.filter(isValidUrl).map(detectLinkProvider))).join(', ')}
              </p>
            )}
            {error && <p id="links-error" role="alert" className="text-xs text-destructive">{error}</p>}
          </div>
          {urls.length <= 1 && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="link-name">Display name (optional)</Label>
              <Input id="link-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Raw footage folder" />
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit">Add {urls.length > 1 ? `${urls.length} links` : 'link'}</Button>
          </DialogFooter>
        </form>
      </AppDialog>
  )
}
