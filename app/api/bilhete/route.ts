import { NextResponse } from 'next/server'
import { responderErro } from '@/lib/erroApi'
import { exigirSessao } from '@/lib/sessaoServer'
import { ehAdmin } from '@/lib/adminServer'
import { createAdminClient } from '@/lib/supabase/admin'
import { imagemBilheteDoLote, enviarBilhetePago } from '@/lib/bilheteBolao'
import { iniciarWhatsApp } from '@/lib/whatsapp'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// GET ?codigo=<codigo_autenticacao> → PNG do bilhete (o código é a "senha" do lote)
export async function GET(req: Request) {
  try { await exigirSessao() } catch (err) { return responderErro('api/bilhete', err) }
  const codigo = new URL(req.url).searchParams.get('codigo') || ''
  if (!UUID.test(codigo)) return NextResponse.json({ erro: 'Código inválido' }, { status: 400 })
  const r = await imagemBilheteDoLote(codigo)
  if (!r) return NextResponse.json({ erro: 'Lote não encontrado' }, { status: 404 })
  return new NextResponse(new Uint8Array(r.png), {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' },
  })
}

// POST { codigo_autenticacao } (admin) → após baixa manual: quita a cobrança e envia o bilhete no WhatsApp
export async function POST(req: Request) {
  if (!(await ehAdmin())) return NextResponse.json({ erro: 'Não autorizado' }, { status: 403 })
  const { codigo_autenticacao: codigo } = await req.json()
  if (!UUID.test(String(codigo || ''))) return NextResponse.json({ erro: 'Código inválido' }, { status: 400 })
  try {
    const db = createAdminClient()
    const { data: jogos } = await db.from('jogos').select('status_pagamento').eq('codigo_autenticacao', codigo)
    const todosPagos = !!jogos?.length && jogos.every(j => j.status_pagamento === 'pago')
    if (!todosPagos) return NextResponse.json({ ok: true, enviado: false, motivo: 'lote ainda tem jogo pendente' })
    await db.from('cobrancas').update({ status: 'pago', pago_em: new Date().toISOString() })
      .eq('codigo_autenticacao', codigo).neq('status', 'pago')
    await iniciarWhatsApp()
    const enviado = await enviarBilhetePago(codigo)
    return NextResponse.json({ ok: true, enviado })
  } catch (e) {
    return NextResponse.json({ erro: (e as Error).message }, { status: 500 })
  }
}
