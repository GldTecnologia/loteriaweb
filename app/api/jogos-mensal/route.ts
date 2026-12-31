import { NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminServer'
import { ErroApi, lerCorpo, responderErro } from '@/lib/erroApi'
import { createAdminClient } from '@/lib/supabase/admin'

const MAX = 1000, PARTE = 200

/** Agenda jogos já registrados para a conferência (só admin). As apostas vêm do banco, não do navegador. */
export async function POST(req: Request) {
  try {
    const userId = await exigirAdmin()
    const c = await lerCorpo(req)
    const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
    const nome_grupo = texto(c.nome_grupo).toUpperCase()
    if (!nome_grupo) throw new ErroApi('Informe o nome do grupo')
    const inicio = parseInt(texto(c.concurso_inicio), 10), fim = parseInt(texto(c.concurso_fim), 10)
    if (!(inicio > 0)) throw new ErroApi('Informe o concurso início')
    if (!(fim > 0)) throw new ErroApi('Informe o concurso fim')
    const valor = parseFloat(texto(c.valor_aposta))
    if (!(valor >= 0)) throw new ErroApi('Informe o valor da aposta')
    if (c.especial !== 'S' && c.especial !== 'N') throw new ErroApi('Informe se é especial')

    const ids = Array.isArray(c.jogos) ? [...new Set(c.jogos as unknown[])] : []
    if (!ids.length) throw new ErroApi('Selecione ao menos um jogo')
    if (ids.length > MAX || !ids.every(i => Number.isInteger(i) && (i as number) > 0)) throw new ErroApi('Seleção de jogos inválida')

    const db = createAdminClient()
    const jogos: { modalidade: string; aposta: string; participante: string }[] = []
    for (let i = 0; i < ids.length; i += PARTE) {
      const { data, error } = await db.from('jogos').select('modalidade, aposta, participante').in('id', ids.slice(i, i + PARTE)).order('participante')
      if (error) throw error
      jogos.push(...data)
    }
    if (jogos.length !== ids.length) throw new ErroApi('Alguns jogos não existem mais. Atualize a página.', 409)

    const { error } = await db.from('jogos_mensal').insert(jogos.map(j => ({
      modalidade: j.modalidade,
      nome_grupo,
      apostas: j.aposta,
      qtd_teimosinha: parseInt(texto(c.qtd_teimosinha), 10) || 1,
      concurso_inicio: inicio,
      concurso_ultimo: 0,
      concurso_fim: fim,
      valor_aposta: valor,
      user_id: userId,
      dias_sorteio: texto(c.dias_sorteio) || null,
      especial: c.especial,
      status: 'A',
      apostador: j.participante,
    })))
    if (error) throw error
    return NextResponse.json({ ok: true, quantidade: jogos.length }, { status: 201 })
  } catch (err) { return responderErro('api/jogos-mensal', err) }
}
