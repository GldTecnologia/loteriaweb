import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { assinarAcesso, COOKIE_ACESSO, opcoesCookie } from '@/lib/acessoSessao'

// Token antigo (gerado em Configurações), agora validado no servidor
export async function POST(req: Request) {
  const { token } = await req.json().catch(() => ({}))
  const t = String(token || '').trim()
  if (!t) return NextResponse.json({ erro: 'Informe o token.' }, { status: 400 })
  const { data } = await createAdminClient().from('tokens_acesso').select('nome, expira_em')
    .eq('token', t).eq('ativo', true).gt('expira_em', new Date().toISOString()).maybeSingle()
  if (!data) return NextResponse.json({ erro: 'Token inválido ou expirado' }, { status: 401 })
  const exp = new Date(data.expira_em).getTime()
  const res = NextResponse.json({ ok: true, nome: data.nome })
  res.cookies.set(COOKIE_ACESSO, await assinarAcesso({ tipo: 'token', nome: data.nome, exp }), opcoesCookie(exp))
  return res
}
