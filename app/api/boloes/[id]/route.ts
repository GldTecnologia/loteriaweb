import { NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminServer'
import { ErroApi, lerCorpo, lerIdNumerico, responderErro } from '@/lib/erroApi'
import { emFila } from '@/lib/filaBolao'
import { createAdminClient } from '@/lib/supabase/admin'
import { validarBolao } from '@/lib/validarBolao'
import type { Bolao } from '@/types'

type Contexto = { params: Promise<{ id: string }> }
type Db = ReturnType<typeof createAdminClient>

async function lerId({ params }: Contexto): Promise<number> {
  await exigirAdmin()
  return lerIdNumerico((await params).id)
}

async function buscar(db: Db, id: number) {
  const [b, j] = await Promise.all([
    db.from('boloes').select('*').eq('id', id).maybeSingle<Bolao>(),
    db.from('jogos').select('id', { count: 'exact', head: true }).eq('bolao_id', id),
  ])
  if (b.error) throw b.error
  if (j.error) throw j.error
  if (!b.data) throw new ErroApi('Bolão não encontrado', 404)
  return { bolao: b.data, totalJogos: j.count ?? 0 }
}

const TRAVADOS = ['modalidade', 'qtd_numeros', 'qtd_jogos', 'valor_cota'] as const

async function editar(id: number, corpo: Record<string, unknown>) {
  const db = createAdminClient()
  const { bolao, totalJogos } = await buscar(db, id)
  const dados = validarBolao(corpo)

  // Com jogos registrados, mudar esses campos deixaria jogos inválidos e cobranças já enviadas com outro valor
  if (totalJogos > 0 && TRAVADOS.some(c => bolao[c] != null && String(bolao[c]) !== String(dados[c]))) {
    throw new ErroApi('Este bolão já tem jogos registrados: modalidade, números por jogo, jogos por participante e valor da cota não podem mudar.', 409)
  }

  const { error } = await db.from('boloes').update(dados).eq('id', id)
  if (error) throw error
}

async function mudarStatus(id: number, status: unknown) {
  if (status !== 'aberto' && status !== 'encerrado') throw new ErroApi('Situação inválida')
  const { data, error } = await createAdminClient().from('boloes').update({ status }).eq('id', id).select('id')
  if (error) throw error
  if (!data.length) throw new ErroApi('Bolão não encontrado', 404)
}

export async function GET(_req: Request, ctx: Contexto) {
  try {
    return NextResponse.json({ ok: true, ...(await buscar(createAdminClient(), await lerId(ctx))) })
  } catch (err) { return responderErro('api/boloes/[id]', err) }
}

/** Só admin. Com { status }, encerra ou reabre; senão edita os dados (concurso e descrição não mudam). */
export async function PATCH(req: Request, ctx: Contexto) {
  try {
    const id = await lerId(ctx)
    const corpo = await lerCorpo(req)
    await emFila(id, () => ('status' in corpo ? mudarStatus(id, corpo.status) : editar(id, corpo)))
    return NextResponse.json({ ok: true })
  } catch (err) { return responderErro('api/boloes/[id]', err) }
}

/** Exclui o bolão e todos os jogos dele (só admin). */
export async function DELETE(_req: Request, ctx: Contexto) {
  try {
    const id = await lerId(ctx)
    await emFila(id, async () => {
      const db = createAdminClient()
      await buscar(db, id)
      const jogos = await db.from('jogos').delete().eq('bolao_id', id)
      if (jogos.error) throw jogos.error
      const { error } = await db.from('boloes').delete().eq('id', id)
      if (error) throw error
    })
    return NextResponse.json({ ok: true })
  } catch (err) { return responderErro('api/boloes/[id]', err) }
}
