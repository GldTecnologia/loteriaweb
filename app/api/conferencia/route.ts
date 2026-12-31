import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { ErroApi, responderErro } from '@/lib/erroApi'
import { exigirSessao } from '@/lib/sessaoServer'

/** Jogos a conferir na tela Conferência: os dos bolões abertos da modalidade. Só para login por e-mail. */
export async function GET(req: Request) {
  try {
    if ((await exigirSessao()).tipo !== 'email') throw new ErroApi('Não autorizado', 403)
    const modalidade = new URL(req.url).searchParams.get('modalidade')
    if (!modalidade) throw new ErroApi('Informe a modalidade')
    const db = createAdminClient()
    const { data: boloes, error } = await db.from('boloes').select('id, concurso').eq('status', 'aberto').eq('modalidade', modalidade)
    if (error) throw error
    if (!boloes.length) return NextResponse.json({ ok: true, concurso: null, jogos: [] })

    const consulta = () => db.from('jogos').select('id, participante, sequencia, aposta')
    let r = await consulta().in('bolao_id', boloes.map(b => b.id))
    if (r.error) throw r.error
    if (!r.data.length) r = await consulta().eq('modalidade', modalidade)  // jogos antigos, sem bolão
    if (r.error) throw r.error
    return NextResponse.json({ ok: true, concurso: boloes[0].concurso, jogos: r.data })
  } catch (err) { return responderErro('api/conferencia', err) }
}
