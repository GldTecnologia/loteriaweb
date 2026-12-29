import { NextResponse } from 'next/server'
import { normalizarTelefone } from '@/lib/utils'
import { verificarCodigo, ErroAcesso } from '@/lib/acessoWhatsapp'
import { assinarAcesso, COOKIE_ACESSO, opcoesCookie } from '@/lib/acessoSessao'

export async function POST(req: Request) {
  const { telefone, codigo } = await req.json().catch(() => ({}))
  const tel = normalizarTelefone(String(telefone || ''))
  const cod = String(codigo || '').replace(/\D/g, '')
  if (!tel || cod.length !== 6) return NextResponse.json({ erro: 'Informe o código de 6 números.' }, { status: 400 })
  try {
    const { bolaoId, exp } = await verificarCodigo(tel, cod)
    const res = NextResponse.json({ ok: true })
    res.cookies.set(COOKIE_ACESSO, await assinarAcesso({ tipo: 'whatsapp', tel, bolao: bolaoId, exp }), opcoesCookie(exp))
    return res
  } catch (e) {
    const st = e instanceof ErroAcesso ? e.status : 500
    if (st === 500) console.error('[ACESSO] verificar:', (e as Error).message)
    return NextResponse.json({ erro: st === 500 ? 'Erro ao validar o código.' : (e as Error).message }, { status: st })
  }
}
