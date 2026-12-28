import { createClient } from './supabase/server'
import { isAdminEmail } from './auth'

/** true se a requisição vem de um admin logado (Supabase Auth + NEXT_PUBLIC_ADMIN_EMAILS). */
export async function ehAdmin(): Promise<boolean> {
  const { data: { user } } = await (await createClient()).auth.getUser()
  return isAdminEmail(user?.email)
}
