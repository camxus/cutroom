'use client'

import * as React from 'react'
import { AppDialog } from '@/components/app-dialog'
import { Button } from '@/components/ui/button'
import { useSession } from '@/hooks/api/use-auth'
import { SignInPanel } from './sign-in-form'

/** Shows the sign in / sign up dialog to people who are not signed in. Renders nothing once signed in. */
export function AuthPrompt() {
  const { session } = useSession()
  const [open, setOpen] = React.useState(true)
  const [here, setHere] = React.useState('/')
  React.useEffect(() => setHere(window.location.pathname + window.location.search), [])
  if (session) return null
  return (
    <>
      <Button onClick={() => setOpen(true)}>Sign in or sign up</Button>
      <AppDialog open={open} onOpenChange={setOpen} className="max-w-sm">
        <SignInPanel heading="h2" signUpNext={here} onDone={() => setOpen(false)} />
      </AppDialog>
    </>
  )
}
