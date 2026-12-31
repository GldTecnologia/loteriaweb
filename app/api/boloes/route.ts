import { NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminServer'
import { lerCorpo, responderErro } from '@/lib/erroApi'
import { exigirSessao } from '@/lib/sessaoServer'
import { createAdminClient } from '@/lib/supabase/admin'
import { validarBolao, validarIdentificacao } from '@/lib/validarBolao'

/**
 * Bolões, do mais novo ao mais antigo. ?id= traz um só; ?status= filtra.
 * O participante do WhatsApp lista apenas os abertos (pelo id, a tela Incluir Jogos precisa saber que encerrou).
 */
export async function GET(req: Request) {
  try {
    const s = await exigirSessao()
    const q = new URL(req.url).searchParams
    let consulta = createAdminClient().from('boloes')
      .select('id, modalidade, concurso, data_sorteio, hora_sorteio, apostas_ate, valor_premio_inicial, valor_cota, qtd_jogos, qtd_numeros, status, descricao, created_at')
      .order('created_at', { ascending: false })
    if (q.get('id')) consulta = consulta.eq('id', Number(q.get('id')) || 0)
    else if (s.tipo === 'participante') consulta = consulta.eq('status', 'aberto')
    else if (q.get('status')) consulta = consulta.eq('status', q.get('status')!)
    const { data, error } = await consulta
    if (error) throw error
    return NextResponse.json({ ok: true, boloes: data })
  } catch (err) { return responderErro('api/boloes', err) }
}

/** Cria um bolão aberto (só admin). */
export async function POST(req: Request) {
  try {
    const created_by = await exigirAdmin()
    const corpo = await lerCorpo(req)
    const { error } = await createAdminClient().from('boloes')
      .insert({ ...validarBolao(corpo), ...validarIdentificacao(corpo), status: 'aberto', created_by })
    if (error) throw error
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (err) { return responderErro('api/boloes', err) }
}
