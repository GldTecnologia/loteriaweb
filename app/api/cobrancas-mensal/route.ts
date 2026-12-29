import { NextResponse } from 'next/server'
import { ehAdmin } from '@/lib/adminServer'
import { createAdminClient } from '@/lib/supabase/admin'
import { reenviarCobranca, gerarCobrancaAvulsa } from '@/lib/cobrancaMensal'
import { darBaixa } from '@/lib/roboPagamento'
import { iniciarWhatsApp } from '@/lib/whatsapp'

// POST { acao: 'reenviar', id }
// POST { acao: 'marcar_pago' | 'marcar_pendente' | 'cancelar', id }
// POST { acao: 'avulsa', nome_grupo, modalidade, valor_por_cota }
export async function POST(req: Request) {
  if (!(await ehAdmin())) return NextResponse.json({ erro: 'Não autorizado' }, { status: 403 })
  const b = await req.json()
  try {
    switch (b.acao) {
      case 'reenviar':
        await iniciarWhatsApp()
        await reenviarCobranca(String(b.id), { atraso: typeof b.atraso === 'boolean' ? b.atraso : undefined })
        return NextResponse.json({ ok: true })
      case 'marcar_pago':
        await darBaixa({ id: String(b.id), codigo_autenticacao: null })
        return NextResponse.json({ ok: true })
      case 'marcar_pendente': {
        const { error } = await createAdminClient().from('cobrancas')
          .update({ status: 'pendente', pago_em: null }).eq('id', String(b.id)).eq('origem', 'mensal')
        if (error) throw error
        return NextResponse.json({ ok: true })
      }
      case 'cancelar': {
        const { error } = await createAdminClient().from('cobrancas')
          .update({ status: 'cancelado', participante_id: null }).eq('id', String(b.id)).eq('origem', 'mensal').neq('status', 'pago')
        if (error) throw error
        return NextResponse.json({ ok: true })
      }
      case 'avulsa': {
        const valor = Number(b.valor_por_cota)
        if (!(valor > 0)) return NextResponse.json({ erro: 'Informe o valor por cota' }, { status: 400 })
        if (!b.nome_grupo || !b.modalidade) return NextResponse.json({ erro: 'Grupo e modalidade obrigatórios' }, { status: 400 })
        await iniciarWhatsApp()
        const r = await gerarCobrancaAvulsa(String(b.nome_grupo), String(b.modalidade), valor, b.atraso === true)
        return NextResponse.json({ ok: true, ...r })
      }
      default:
        return NextResponse.json({ erro: 'Ação inválida' }, { status: 400 })
    }
  } catch (e) {
    return NextResponse.json({ erro: (e as Error).message }, { status: 500 })
  }
}
