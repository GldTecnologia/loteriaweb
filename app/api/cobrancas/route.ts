import { NextResponse } from 'next/server'
import { responderErro } from '@/lib/erroApi'
import { exigirSessao } from '@/lib/sessaoServer'
import { criarCobrancaBolao } from '@/lib/roboPagamento'
import { iniciarWhatsApp } from '@/lib/whatsapp'

// Chamado pela tela de jogos logo após registrar o lote.
// Só recebe o codigo_autenticacao: telefone e valor vêm do banco (não do navegador),
// assim ninguém consegue usar esta rota para mandar mensagem a um número qualquer.
export async function POST(req: Request) {
  try { await exigirSessao() } catch (err) { return responderErro('api/cobrancas', err) }
  try {
    const { codigo_autenticacao } = await req.json()
    if (!codigo_autenticacao || !/^[0-9a-f-]{36}$/i.test(codigo_autenticacao)) {
      return NextResponse.json({ ok: false, erro: 'codigo_autenticacao inválido' }, { status: 400 })
    }
    await iniciarWhatsApp()
    const r = await criarCobrancaBolao(codigo_autenticacao)
    return NextResponse.json({ ok: true, nova: r.nova, enviada: r.enviada, valor: r.cobranca.valor })
  } catch (err) {
    console.error('[api/cobrancas]', err)
    return NextResponse.json({ ok: false, erro: (err as Error).message }, { status: 500 })
  }
}
