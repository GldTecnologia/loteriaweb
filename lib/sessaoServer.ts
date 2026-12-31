import { cookies } from 'next/headers'
import { createClient } from './supabase/server'
import { isAdminEmail } from './auth'
import { lerAcesso, COOKIE_ACESSO } from './acessoSessao'
import { ErroApi } from './erroApi'

export type SessaoServidor =
  | { tipo: 'email'; admin: boolean; userId: string }
  | { tipo: 'participante'; admin: false; telefone: string | null }

/** Quem está fazendo a requisição: login por e-mail ou participante do WhatsApp. 401 se ninguém. */
export async function exigirSessao(): Promise<SessaoServidor> {
  const { data: { user } } = await (await createClient()).auth.getUser()
  if (user) return { tipo: 'email', admin: isAdminEmail(user.email), userId: user.id }
  const acesso = await lerAcesso((await cookies()).get(COOKIE_ACESSO)?.value)
  if (!acesso) throw new ErroApi('Sua sessão expirou. Entre novamente.', 401)
  return { tipo: 'participante', admin: false, telefone: acesso.tel ?? null }
}
