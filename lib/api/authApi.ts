import { supabase } from './client'

export const authApi = {
  sendMagicLink: async (email: string) => {
    const { error } = await supabase().auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } })
    if (error) throw new Error(error.message)
  },
  user: async () => (await supabase().auth.getSession()).data.session?.user ?? null,
  signOut: async () => {
    const { error } = await supabase().auth.signOut()
    if (error) throw new Error(error.message)
  },
}
