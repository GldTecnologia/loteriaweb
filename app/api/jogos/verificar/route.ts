import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { ErroApi, lerCorpo, responderErro } from '@/lib/erroApi'
import { mesmoNome } from '@/lib/jogosLeitura'
import { exigirSessao } from '@/lib/sessaoServer'

/**
 * Apoio à inclusão de jogos. Com `participante`: quantos jogos já tem no bolão e a maior sequência.
 * Com `aposta`: quem já registrou essas dezenas. É POST para o nome não ficar no endereço nem nos logs.
 */
export async function POST(req: Request) {
  try {
    await exigirSessao()
    const c = await lerCorpo(req)
    const bolaoId = Number(c.bolao_id)
    if (!Number.isInteger(bolaoId) || bolaoId <= 0) throw new ErroApi('Bolão inválido')
    const db = createAdminClient()

    if (typeof c.aposta === 'string' && /^\d{2}(, \d{2})+$/.test(c.aposta)) {
      const { data, error } = await db.from('jogos').select('participante').eq('bolao_id', bolaoId).eq('aposta', c.aposta).limit(1)
      if (error) throw error
      return NextResponse.json({ ok: true, repetido: data[0]?.participante ?? null })
    }

    const nome = typeof c.participante === 'string' ? c.participante.trim() : ''
    if (!nome || nome.length > 200) throw new ErroApi('Informe o participante')
    // ilike só aproxima (% e _ são curingas); a comparação exata é feita aqui
    const { data, error } = await db.from('jogos').select('participante, sequencia').eq('bolao_id', bolaoId)
      .ilike('participante', `%${nome.replace(/[\\%_]/g, '\\$&')}%`)
    if (error) throw error
    const meus = data.filter(j => mesmoNome(j.participante, nome))
    return NextResponse.json({
      ok: true, quantidade: meus.length,
      maiorSequencia: Math.max(0, ...meus.map(j => parseInt(j.sequencia, 10)).filter(n => !isNaN(n))),
    })
  } catch (err) { return responderErro('api/jogos/verificar', err) }
}
