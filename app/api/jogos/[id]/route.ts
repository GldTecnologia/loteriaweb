import { NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminServer'
import { ErroApi, lerCorpo, lerIdNumerico, responderErro } from '@/lib/erroApi'
import { CAMPOS_JOGO, mesmoNome, paraTela, type LinhaJogo } from '@/lib/jogosLeitura'
import { exigirSessao } from '@/lib/sessaoServer'
import { createAdminClient } from '@/lib/supabase/admin'

/** Comprovante: os jogos do participante no bolão e quantas pessoas há no lote (cada uma paga 1 cota). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await exigirSessao()
    const id = lerIdNumerico((await params).id)
    const db = createAdminClient()
    const { data: base, error } = await db.from('jogos').select(CAMPOS_JOGO).eq('id', id).maybeSingle<LinhaJogo>()
    if (error) throw error
    // Participante do WhatsApp só abre o que foi registrado com o número dele; não diz se o jogo existe
    if (!base || (s.tipo === 'participante' && (!s.telefone || base.telefone !== s.telefone))) {
      throw new ErroApi('Jogo não encontrado', 404)
    }

    let participantes = 1
    if (base.codigo_autenticacao) {
      const { data, error } = await db.from('jogos').select('participante').eq('codigo_autenticacao', base.codigo_autenticacao)
      if (error) throw error
      participantes = Math.max(1, new Set(data.map(l => String(l.participante).trim().toUpperCase())).size)
    }

    let jogos = [base]
    if (base.bolao_id) {
      let consulta = db.from('jogos').select(CAMPOS_JOGO).eq('bolao_id', base.bolao_id)
        .ilike('participante', `%${base.participante.trim().replace(/[\\%_]/g, '\\$&')}%`)
      if (s.tipo === 'participante') consulta = consulta.eq('telefone', s.telefone!)
      const { data, error } = await consulta.order('sequencia', { ascending: true }).returns<LinhaJogo[]>()
      if (error) throw error
      jogos = data.filter(j => mesmoNome(j.participante, base.participante))
    }
    return NextResponse.json({ ok: true, participantes, jogos: jogos.map(j => paraTela(j, s)) })
  } catch (err) { return responderErro('api/jogos/[id]', err) }
}

/** Baixa manual ou estorno do pagamento de um jogo (só admin). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await exigirAdmin()
    const id = lerIdNumerico((await params).id)
    const { status_pagamento } = await lerCorpo(req)
    if (status_pagamento !== 'pago' && status_pagamento !== 'pendente') throw new ErroApi('Situação de pagamento inválida')
    const { data, error } = await createAdminClient().from('jogos').update({ status_pagamento }).eq('id', id).select('id')
    if (error) throw error
    if (!data.length) throw new ErroApi('Jogo não encontrado', 404)
    return NextResponse.json({ ok: true })
  } catch (err) { return responderErro('api/jogos/[id]', err) }
}
