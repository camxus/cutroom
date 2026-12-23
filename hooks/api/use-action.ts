'use client'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

/** A write: errors are shown, and data is refetched whether it succeeded or not. Resolves to undefined on failure. */
export function useAction<A extends unknown[], R>(fn: (...args: A) => Promise<R>) {
  const qc = useQueryClient()
  const m = useMutation({
    // A successful write never resolves to undefined, so callers can tell it from a failure.
    mutationFn: async (args: A) => { const r = await fn(...args); return (r === undefined ? null : r) as R },
    onError: (e) => toast.error(e.message),
    onSettled: () => qc.invalidateQueries({ queryKey: ['db'] }),
  })
  return (...args: A): Promise<R | undefined> => m.mutateAsync(args).catch(() => undefined)
}
