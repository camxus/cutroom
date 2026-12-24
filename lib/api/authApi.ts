import { webUrl } from '@/lib/native'
import { supabase, unwrap } from './client'

export interface Session { id: string; email: string; name: string; first: string; last: string; newEmail?: string; roles: string[]; manager: boolean; muted: string[] }

const redirect = () => ({ emailRedirectTo: webUrl() || undefined })
/** Supabase's wording for mail problems means little to someone signing up. */
function readable(message: string) {
  if (/email rate limit/i.test(message)) return 'Too many emails were sent recently. Please try again in an hour.'
  if (/not authorized|sending .*email/i.test(message)) return 'We could not send the verification email. Please contact the studio.'
  return message
}
const check = <T extends { error: { message: string } | null }>(r: T) => { if (r.error) throw new Error(readable(r.error.message)); return r }

export const authApi = {
  session: async (): Promise<Session | null> => {
    const user = (await supabase().auth.getSession()).data.session?.user
    if (!user?.email) return null
    const rows = unwrap(await supabase().from('user_roles').select('role').eq('user_id', user.id).eq('enabled', true)) ?? []
    const meta = user.user_metadata
    const roles: string[] = rows.length ? rows.map((r) => r.role as string) : (meta.roles ?? ['client'])
    const email = user.email.toLowerCase()
    return {
      id: user.id,
      email,
      name: [meta.first_name, meta.last_name].filter(Boolean).join(' ') || email,
      first: meta.first_name ?? '',
      last: meta.last_name ?? '',
      newEmail: user.new_email,
      roles,
      manager: roles.includes('manager') || roles.includes('video_editor'),
      muted: meta.muted ?? [],
    }
  },
  signIn: async (email: string, password: string) => void check(await supabase().auth.signInWithPassword({ email, password })),
  signUp: async (v: { first: string; last: string; email: string; password: string }, roles: string[]) => {
    const { data } = check(await supabase().auth.signUp({ email: v.email, password: v.password, options: { ...redirect(), data: { first_name: v.first, last_name: v.last, roles } } }))
    return !!data.session
  },
  signOut: async () => void check(await supabase().auth.signOut()),
  saveRoles: async (userId: string, roles: string[]) => {
    const rows = ['video_editor', 'manager', 'client'].map((role) => ({ user_id: userId, role, enabled: roles.includes(role) }))
    check(await supabase().from('user_roles').upsert(rows, { onConflict: 'user_id,role' }))
  },
  updateProfile: async (data: { first_name?: string; last_name?: string; muted?: string[] }) => void check(await supabase().auth.updateUser({ data })),
  /** The old address stays in use until the confirmation link is opened. */
  changeEmail: async (email: string) => void check(await supabase().auth.updateUser({ email }, redirect())),
  changePassword: async (email: string, current: string, next: string) => {
    await authApi.signIn(email, current)
    check(await supabase().auth.updateUser({ password: next }))
  },
}
