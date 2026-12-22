import { SUPABASE_KEY, SUPABASE_URL } from './env'
import { supabase } from './api/client'
import { webUrl } from './native'

export const connected = () => !!(SUPABASE_URL && SUPABASE_KEY)
const redirect = () => ({ emailRedirectTo: webUrl() || undefined })
const check = <T extends { error: { message: string } | null }>(r: T) => { if (r.error) throw new Error(r.error.message); return r }

export async function signUp(v: { first: string; last: string; email: string; password: string }, roles: string[]) {
  const { data } = check(await supabase().auth.signUp({ email: v.email, password: v.password, options: { ...redirect(), data: { first_name: v.first, last_name: v.last, roles } } }))
  return !!data.session
}
/** The roles this user chose, stored in their account. Signed-in users only. */
export async function loadRoles(): Promise<string[]> {
  const { data: { user } } = await supabase().auth.getUser()
  if (!user) return []
  const { data } = check(await supabase().from('user_roles').select('role').eq('user_id', user.id).eq('enabled', true))
  return (data ?? []).map((r: { role: string }) => r.role)
}
export async function saveRoles(roles: string[]) {
  const { data: { user } } = await supabase().auth.getUser()
  if (!user) throw new Error('Sign in to save your roles.')
  const all = ['video_editor', 'manager', 'client']
  check(await supabase().from('user_roles').upsert(all.map((role) => ({ user_id: user.id, role, enabled: roles.includes(role) })), { onConflict: 'user_id,role' }))
  window.dispatchEvent(new Event('cutroom:roles-changed'))
}
export const signIn = async (email: string, password: string) => void check(await supabase().auth.signInWithPassword({ email, password }))
export const signOut = async () => void check(await supabase().auth.signOut())
export const updateProfile = async (first_name: string, last_name: string) => void check(await supabase().auth.updateUser({ data: { first_name, last_name } }))
/** The old address stays in use until the confirmation link is opened. */
export const changeEmail = async (email: string) => void check(await supabase().auth.updateUser({ email }, redirect()))
export async function changePassword(email: string, current: string, next: string) {
  await signIn(email, current)
  check(await supabase().auth.updateUser({ password: next }))
}
