import { NextResponse } from 'next/server'
import { ehAdmin } from '@/lib/adminServer'
import { emFila } from '@/lib/filaBolao'
import { createAdminClient } from '@/lib/supabase/admin'
import { MODALIDADE_CONFIG, type Bolao, type Modalidade } from '@/types'

class ErroBolao extends Error {
  constructor(msg: string, public status = 400) { super(msg) }
}

type Contexto = { params: Promise<{ id: string }> }
type Db = ReturnType<typeof createAdminClient>

async function lerId({ params }: Contexto): Promise<number> {
  if (!(await ehAdmin())) throw new ErroBolao('Não autorizado', 403)
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) throw new ErroBolao('Bolão inválido')
  return id
}

function responderErro(err: unknown) {
  if (err instanceof ErroBolao) return NextResponse.json({ ok: false, erro: err.message }, { status: err.status })
  console.error('[api/boloes]', (err as Error).message)
  return NextResponse.json({ ok: false, erro: 'Não foi possível concluir. Tente novamente.' }, { status: 500 })
}

async function buscar(db: Db, id: number) {
  const [b, j] = await Promise.all([
    db.from('boloes').select('*').eq('id', id).maybeSingle<Bolao>(),
    db.from('jogos').select('id', { count: 'exact', head: true }).eq('bolao_id', id),
  ])
  if (b.error) throw b.error
  if (j.error) throw j.error
  if (!b.data) throw new ErroBolao('Bolão não encontrado', 404)
  return { bolao: b.data, totalJogos: j.count ?? 0 }
}

/** Confere os dados do formulário e devolve só as colunas que podem ser editadas. */
function validar(c: Record<string, unknown>) {
  const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const modalidade = texto(c.modalidade) as Modalidade
  const config = Object.hasOwn(MODALIDADE_CONFIG, modalidade) ? MODALIDADE_CONFIG[modalidade] : null
  if (!config) throw new ErroBolao('Selecione a modalidade')

  const concurso = texto(c.concurso)
  if (!concurso || concurso.length > 20) throw new ErroBolao('Informe o número do concurso')

  const data_sorteio = texto(c.data_sorteio)
  const dia = new Date(`${data_sorteio}T12:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data_sorteio) || isNaN(dia.getTime()) || dia.toISOString().slice(0, 10) !== data_sorteio) {
    throw new ErroBolao('Informe a data do sorteio')
  }
  const hora_sorteio = texto(c.hora_sorteio) || null
  if (hora_sorteio && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora_sorteio)) throw new ErroBolao('Horário do sorteio inválido')

  let apostas_ate: string | null = null
  if (texto(c.apostas_ate)) {
    const prazo = new Date(texto(c.apostas_ate))
    if (isNaN(prazo.getTime())) throw new ErroBolao('Prazo das apostas inválido')
    if (prazo > new Date(`${data_sorteio}T${hora_sorteio ?? '23:59'}:00-03:00`)) {
      throw new ErroBolao('O prazo das apostas não pode ser depois do sorteio')
    }
    apostas_ate = prazo.toISOString()
  }

  const dinheiro = (v: unknown, max: number) => (typeof v === 'number' && v >= 0 && v < max ? Math.round(v * 100) / 100 : null)
  const valor_cota = dinheiro(c.valor_cota, 1e8)
  if (!valor_cota) throw new ErroBolao('Informe o valor da cota')
  const valor_premio_inicial = dinheiro(c.valor_premio_inicial, 1e10)
  if (valor_premio_inicial === null) throw new ErroBolao('Prêmio estimado inválido')

  const qtd_numeros = Number(c.qtd_numeros)
  if (!config.quantidades.includes(qtd_numeros)) throw new ErroBolao('Informe a quantidade de números por jogo')
  const qtd_jogos = Number(c.qtd_jogos)
  if (!Number.isInteger(qtd_jogos) || qtd_jogos < 1 || qtd_jogos > 50) throw new ErroBolao('Informe de 1 a 50 jogos por participante')

  const descricao = texto(c.descricao) || null
  if (descricao && descricao.length > 200) throw new ErroBolao('Descrição muito longa (máximo de 200 caracteres)')

  return { modalidade, concurso, data_sorteio, hora_sorteio, apostas_ate, valor_cota, valor_premio_inicial, qtd_numeros, qtd_jogos, descricao }
}

type Dados = ReturnType<typeof validar>

/** Nome do bolão na fila da conferência (mesma regra de /api/sincronizar). */
const nomeNaFila = (b: { descricao?: string | null; modalidade: string; concurso: string }) => b.descricao || `${b.modalidade} ${b.concurso}`

/**
 * Jogos já sincronizados guardam concurso e nome próprios em jogos_mensal. Se um deles mudar no bolão,
 * a fila acompanha; senão a conferência sairia com o concurso antigo.
 * Devolve como desfazer, ou null se não havia nada na fila.
 */
async function acompanharFila(db: Db, antes: Bolao, depois: Dados): Promise<(() => Promise<unknown>) | null> {
  const de = { nome_grupo: nomeNaFila(antes), concurso_inicio: Number(antes.concurso), concurso_fim: Number(antes.concurso) }
  const para = { nome_grupo: nomeNaFila(depois), concurso_inicio: Number(depois.concurso), concurso_fim: Number(depois.concurso) }
  if (!Number.isInteger(de.concurso_inicio) || (de.nome_grupo === para.nome_grupo && de.concurso_inicio === para.concurso_inicio)) return null

  const { data, error } = await db.from('jogos_mensal').select('id, status, concurso_ultimo')
    .eq('modalidade', antes.modalidade).eq('nome_grupo', de.nome_grupo).eq('especial', 'S').eq('concurso_inicio', de.concurso_inicio)
  if (error) throw error
  if (!data.length) return null
  if (data.some(r => r.status !== 'A' || r.concurso_ultimo)) {
    throw new ErroBolao('Este bolão já foi conferido: não é possível mudar o concurso nem a descrição.', 409)
  }
  if (!Number.isInteger(para.concurso_inicio) || para.concurso_inicio <= 0) {
    throw new ErroBolao('Informe só números no concurso: este bolão já está na fila da conferência.')
  }
  const ids = data.map(r => r.id)
  const { error: erro } = await db.from('jogos_mensal').update(para).in('id', ids)
  if (erro) throw erro
  return async () => db.from('jogos_mensal').update(de).in('id', ids)
}

const TRAVADOS = ['modalidade', 'qtd_numeros', 'qtd_jogos', 'valor_cota'] as const

async function editar(id: number, corpo: Record<string, unknown>) {
  const db = createAdminClient()
  const { bolao, totalJogos } = await buscar(db, id)
  const dados = validar(corpo)

  // Com jogos registrados, mudar esses campos deixaria jogos inválidos e cobranças já enviadas com outro valor
  if (totalJogos > 0 && TRAVADOS.some(c => bolao[c] != null && String(bolao[c]) !== String(dados[c]))) {
    throw new ErroBolao('Este bolão já tem jogos registrados: modalidade, números por jogo, jogos por participante e valor da cota não podem mudar.', 409)
  }

  const desfazer = await acompanharFila(db, bolao, dados)
  const { error } = await db.from('boloes').update(dados).eq('id', id)
  if (error) {
    await desfazer?.()
    throw error
  }
  return { filaAtualizada: !!desfazer }
}

export async function GET(_req: Request, ctx: Contexto) {
  try {
    return NextResponse.json({ ok: true, ...(await buscar(createAdminClient(), await lerId(ctx))) })
  } catch (err) { return responderErro(err) }
}

/** Edita as informações do bolão (só admin). O status continua nos botões Encerrar e Reabrir. */
export async function PATCH(req: Request, ctx: Contexto) {
  try {
    const id = await lerId(ctx)
    const corpo = await req.json().catch(() => null)
    if (!corpo || typeof corpo !== 'object') throw new ErroBolao('Dados inválidos')
    return NextResponse.json({ ok: true, ...(await emFila(id, () => editar(id, corpo))) })
  } catch (err) { return responderErro(err) }
}
