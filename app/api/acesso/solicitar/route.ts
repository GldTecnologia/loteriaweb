import { NextResponse } from 'next/server'
import { normalizarTelefone } from '@/lib/utils'
import { solicitarCodigo, ErroAcesso } from '@/lib/acessoWhatsapp'

export async function POST(req: Request) {
  const { telefone, novo } = await req.json().catch(() => ({}))
  const tel = normalizarTelefone(String(telefone || ''))
  if (!tel) return NextResponse.json({ erro: 'Informe o WhatsApp com DDD (ex: 62999999999).' }, { status: 400 })
  try {
    return NextResponse.json({ ok: true, ...(await solicitarCodigo(tel, { forcarNovo: novo === true })) })
  } catch (e) {
    const st = e instanceof ErroAcesso ? e.status : 500
    if (st === 500) console.error('[ACESSO] solicitar:', (e as Error).message)
    return NextResponse.json({ erro: st === 500 ? 'Erro ao enviar o código.' : (e as Error).message }, { status: st })
  }
}
