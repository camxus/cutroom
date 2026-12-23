import { QueryCache, QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, refetchOnWindowFocus: true } },
  queryCache: new QueryCache({ onError: (e) => toast.error(e.message, { id: e.message }) }),
})
