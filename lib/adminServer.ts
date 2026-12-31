import { createClient } from './supabase/server'
import { isAdminEmail } from './auth'
import { ErroApi } from './erroApi'

/** true se a requisição vem de um admin logado (Supabase Auth + NEXT_PUBLIC_ADMIN_EMAILS). */
export async function ehAdmin(): Promise<boolean> {
  const { data: { user } } = await (await createClient()).auth.getUser()
  return isAdminEmail(user?.email)
}

/** Interrompe a rota com 403 se não for admin. Devolve o id do usuário. */
export async function exigirAdmin(): Promise<string> {
  const { data: { user } } = await (await createClient()).auth.getUser()
  if (!user || !isAdminEmail(user.email)) throw new ErroApi('Não autorizado', 403)
  return user.id
}
