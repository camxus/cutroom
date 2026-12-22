'use client'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { authApi } from '@/lib/api/authApi'
import { USE_MOCKS } from '@/lib/env'
import { keys } from './query-keys'

export function useAuth() {
  const qc = useQueryClient()
  const user = useQuery({ queryKey: keys.user, queryFn: () => (USE_MOCKS ? null : authApi.user()) })
  const signIn = useMutation({
    mutationFn: async (email: string) => { if (!USE_MOCKS) await authApi.sendMagicLink(email) },
    onSuccess: () => toast.success('Check your email for the sign-in link'),
    onError: (e) => toast.error(e.message),
  })
  const signOut = useMutation({
    mutationFn: async () => { if (!USE_MOCKS) await authApi.signOut() },
    onSuccess: () => qc.clear(),
    onError: (e) => toast.error(e.message),
  })
  return { user, signIn, signOut }
}
