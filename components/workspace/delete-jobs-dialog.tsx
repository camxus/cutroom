'use client'
import { toast } from 'sonner'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { useJobActions } from '@/hooks/api/use-jobs'
import type { Job } from '@/lib/types'

/** Asks before deleting. Open while `jobs` has entries. */
export function DeleteJobsDialog({ jobs, onClose, onDone }: { jobs: Job[] | null; onClose: () => void; onDone?: () => void }) {
  const { deleteJobs } = useJobActions()
  const list = jobs ?? []
  const what = list.length === 1 ? list[0].key : `${list.length} jobs`
  return (
    <AlertDialog open={list.length > 0} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {what}?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes {list.length === 1 ? 'the job' : 'these jobs'} with {list.length === 1 ? 'its' : 'their'} files, deliverables, revisions and comments, and takes {list.length === 1 ? 'it' : 'them'} off any invoice you download later. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => {
              void deleteJobs(list.map((j) => j.id)).then((ok) => {
                if (ok === undefined) return
                toast.success(`Deleted ${what}`)
                onDone?.()
              })
              onClose()
            }}
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
