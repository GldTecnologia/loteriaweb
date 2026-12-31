import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isAdminEmail } from '@/lib/auth'
import { lerAcesso, COOKIE_ACESSO } from '@/lib/acessoSessao'
import { statusAgendador } from '@/lib/agendador'
import { proximaJanela } from '@/lib/agendadorJanela'
import { getWaStatus } from '@/lib/whatsapp'
import { proximoEnvio, type MensagemAgendada } from '@/lib/mensagensHorario'
import { apostasAbertas, prazoApostas } from '@/lib/utils'
import {
  contarParticipantes, instanteSorteio, linhaDoTempo, resumoFinanceiro, situacaoConcurso, sorteioPassou,
  type Conferencia, type JogoResumo, type Resultado,
} from '@/lib/dashboard'
import type { Bolao } from '@/types'
import type { ContestSummary, DashboardData, MyGamesLot, ServiceStatus } from '@/types/dashboard'

type Agendador = Awaited<ReturnType<typeof statusAgendador>>

// ─── Resultado oficial (só depois do horário do sorteio; guardado em memória) ─

const ROTAS: Record<string, string> = { 'Mega-Sena': 'megasena', 'Lotofácil': 'lotofacil', 'Quina': 'quina', 'Dupla Sena': 'duplasena' }
const cache = new Map<string, { r: Resultado; ate: number }>()

async function consultarResultado(b: Bolao): Promise<Resultado> {
  if (!sorteioPassou(b)) return { estado: 'futuro' }
  const concurso = Number(b.concurso)
  if (!ROTAS[b.modalidade] || !Number.isInteger(concurso) || concurso <= 0) return { estado: 'indisponivel' }
  const chave = `${b.modalidade}:${concurso}`
  const guardado = cache.get(chave)
  if (guardado && guardado.ate > Date.now()) return guardado.r
  let r: Resultado
  try {
    const res = await fetch(`https://servicebus2.caixa.gov.br/portaldeloterias/api/${ROTAS[b.modalidade]}/${concurso}`,
      { signal: AbortSignal.timeout(4000), cache: 'no-store' })
    if ([403, 429, 502, 503, 504].includes(res.status)) throw new Error(`HTTP ${res.status}`)
    const d = res.ok ? await res.json() : null
    const saiu = d?.listaDezenas?.length && (b.modalidade !== 'Dupla Sena' || d.listaDezenasSegundoSorteio?.length)
    // Para concurso ainda não apurado a Caixa responde 404/500: conta como não publicado
    r = saiu ? { estado: 'publicado', data: String(d.dataApuracao) } : { estado: 'nao_publicado' }
  } catch {
    r = { estado: 'indisponivel' }
  }
  cache.set(chave, { r, ate: Date.now() + (r.estado === 'publicado' ? 24 * 3600_000 : 2 * 60_000) })
  return r
}

// ─── Banco ────────────────────────────────────────────────────────────────────

/** Todos os jogos dos bolões, em páginas (o Supabase devolve no máximo 1.000 por consulta). */
async function buscarJogos(db: SupabaseClient, ids: number[]): Promise<JogoResumo[]> {
  const PAGINA = 1000
  const todos: JogoResumo[] = []
  for (let de = 0; ids.length; de += PAGINA) {
    const { data, error } = await db.from('jogos')
      .select('bolao_id, participante, codigo_autenticacao, status_pagamento')
      .in('bolao_id', ids).order('id').range(de, de + PAGINA - 1)
    if (error) throw error
    todos.push(...(data as JogoResumo[]))
    if (data.length < PAGINA) break
  }
  return todos
}

/** Jogos do telefone confirmado no login. O telefone vem do cookie assinado, nunca do navegador. */
async function buscarMeusJogos(db: SupabaseClient, tel: string | undefined, boloes: Bolao[]): Promise<MyGamesLot[]> {
  if (!tel || !boloes.length) return []
  const { data, error } = await db.from('jogos')
    .select('id, bolao_id, participante, aposta, codigo_autenticacao, status_pagamento')
    .eq('telefone', tel).in('bolao_id', boloes.map(b => b.id)).order('id')
  if (error) throw error
  const lotes = new Map<string, MyGamesLot>()
  for (const j of data) {
    const b = boloes.find(x => Number(x.id) === Number(j.bolao_id))
    if (!b) continue
    const lote: MyGamesLot = lotes.get(j.codigo_autenticacao) ?? { receiptId: j.id, modality: b.modalidade, contestNumber: String(b.concurso), games: [] }
    lote.games.push({ id: j.id, participant: j.participante, numbers: j.aposta, paid: j.status_pagamento === 'pago' })
    lotes.set(j.codigo_autenticacao, lote)
  }
  return [...lotes.values()]
}

/** Nome do bolão na conferência: o mesmo usado em /api/sincronizar. */
const nomeNaConferencia = (b: Bolao) => b.descricao || `${b.modalidade} ${b.concurso}`

async function buscarFila(db: SupabaseClient, boloes: Bolao[]): Promise<Set<string>> {
  if (!boloes.length) return new Set()
  const { data, error } = await db.from('jogos_mensal').select('modalidade, nome_grupo, concurso_inicio')
    .eq('especial', 'S').eq('status', 'A').in('concurso_inicio', [...new Set(boloes.map(b => Number(b.concurso)).filter(Number.isFinite))])
  if (error) throw error
  return new Set(data.map(x => `${x.modalidade}|${x.nome_grupo}|${x.concurso_inicio}`))
}

function conferenciaDe(b: Bolao, fila: Set<string>, ag: Agendador | null): Conferencia {
  const grupo = nomeNaConferencia(b)
  const item = ag?.ultimoResumo?.find(i => i.modalidade === b.modalidade && i.grupo === grupo && Number(i.concurso) === Number(b.concurso))
  if (item?.situacao === 'conferido') return { estado: 'conferido', em: ag?.ultimaExecucao ?? undefined }
  if (!fila.has(`${b.modalidade}|${grupo}|${Number(b.concurso)}`)) return { estado: 'sem_registro' }
  if (ag?.rodando) return { estado: 'executando' }
  return { estado: item?.situacao === 'erro' ? 'erro' : 'na_fila' }
}

// ─── Serviços (somente admin) ─────────────────────────────────────────────────

async function servicos(ag: Agendador | null): Promise<ServiceStatus[]> {
  const lista: ServiceStatus[] = [
    { id: 'whatsapp', name: 'Robô WhatsApp', status: getWaStatus().conectado ? 'online' : 'offline' },
  ]
  if (!ag) {
    lista.push(...['Agendador de tarefas', 'Conferência automática', 'Consulta de resultados']
      .map((name, i): ServiceStatus => ({ id: `ag${i}`, name, status: 'unavailable' })))
  } else {
    const ligado = ag.iniciado && ag.config.ativo
    const proxima = ligado ? proximaJanela(ag.config)?.toISOString() : undefined
    const ultima = ag.ultimaExecucao ?? undefined
    const resumo = ag.ultimoResumo ?? []
    const erro = resumo.find(i => i.situacao === 'erro')
    const consultados = resumo.filter(i => ['conferido', 'aguardando_rateio', 'sem_resultado'].includes(i.situacao))
    lista.push({
      id: 'agendador', name: 'Agendador de tarefas',
      status: ligado ? 'online' : 'offline',
      detail: !ag.iniciado ? 'Não iniciado neste servidor' : !ag.config.ativo ? 'Desligado na tela Agendador' : ag.agendamentoAtual ? `Na janela: ${ag.agendamentoAtual}` : undefined,
      nextExecution: proxima,
    }, {
      id: 'conferencia', name: 'Conferência automática',
      status: ag.rodando ? 'running' : erro ? 'error' : !ultima ? 'unavailable' : ligado ? 'waiting' : 'offline',
      detail: erro ? `Falha em ${erro.modalidade}, ${erro.grupo}` : undefined,
      lastExecution: ultima, nextExecution: proxima,
    }, {
      id: 'resultados', name: 'Consulta de resultados',
      status: consultados.some(i => i.situacao !== 'sem_resultado') ? 'online' : consultados.length ? 'waiting' : 'unavailable',
      detail: consultados.length && consultados.every(i => i.situacao === 'sem_resultado') ? 'Resultado ainda não publicado na última consulta' : undefined,
      lastExecution: consultados.length ? ultima : undefined,
    })
  }

  const msg: ServiceStatus = { id: 'mensagens', name: 'Processamento de mensagens', status: 'unavailable' }
  try {
    const db = createAdminClient()
    const [m, e] = await Promise.all([
      db.from('mensagens_agendadas').select('*').eq('ativo', true),
      db.from('mensagens_envios').select('status, detalhe, created_at').order('created_at', { ascending: false }).limit(1),
    ])
    if (!m.error && !e.error) {
      const ultimo = e.data[0]
      const prox = (m.data as MensagemAgendada[]).map(x => proximoEnvio(x)).filter(x => x !== null).sort((a, b) => a.getTime() - b.getTime())[0]
      msg.status = !ag?.iniciado ? 'offline' : ultimo?.status === 'erro' ? 'error' : ultimo?.status === 'enviando' ? 'running' : prox ? 'waiting' : ultimo ? 'online' : 'waiting'
      msg.detail = ultimo?.status === 'erro' ? ultimo.detalhe ?? undefined : !prox ? 'Nenhum envio programado' : undefined
      msg.lastExecution = ultimo?.created_at
      msg.nextExecution = prox?.toISOString()
    }
  } catch { /* fica "não disponível" */ }
  return [...lista, msg]
}

// ─── GET ?modalidade=&concurso=&bolao=&situacao= ──────────────────────────────

export async function GET(req: Request) {
  const { data: { user } } = await (await createClient()).auth.getUser()
  const acesso = user ? null : await lerAcesso((await cookies()).get(COOKIE_ACESSO)?.value)
  if (!user && !acesso) {
    return NextResponse.json({ erro: 'Não autorizado' }, { status: 401 })
  }
  const db = createAdminClient()
  const admin = isAdminEmail(user?.email)
  const q = new URL(req.url).searchParams
  // Participante do WhatsApp: só bolões abertos, sem valores nem pagamentos do grupo
  const participante = !user
  const situacao = participante ? 'ativos' : q.get('situacao') || 'ativos'

  const { data, error } = await db.from('boloes').select('*').order('data_sorteio', { ascending: false })
  if (error) {
    console.error('[api/dashboard] boloes:', error.message)
    return NextResponse.json({ erro: 'Não foi possível carregar os bolões' }, { status: 500 })
  }
  const todos = (data as Bolao[]).filter(b => !participante || b.status === 'aberto')
  const boloes = todos.filter(b =>
    (situacao === 'todos' || b.status === (situacao === 'ativos' ? 'aberto' : situacao)) &&
    (!q.get('modalidade') || b.modalidade === q.get('modalidade')) &&
    (!q.get('concurso') || String(b.concurso) === q.get('concurso')) &&
    (!q.get('bolao') || String(b.id) === q.get('bolao')))
  // Abertos primeiro, do sorteio mais próximo ao mais distante; depois os demais, do mais recente
  const quando = (b: Bolao) => Date.parse(`${b.data_sorteio}T${(b.hora_sorteio || '23:59').slice(0, 5)}:00-03:00`) || 0
  boloes.sort((a, b) => Number(b.status === 'aberto') - Number(a.status === 'aberto')
    || (a.status === 'aberto' ? quando(a) - quando(b) : quando(b) - quando(a)))

  const falhou = (onde: string) => (e: unknown) => { console.error(`[api/dashboard] ${onde}:`, (e as Error).message); return null }
  const [jogos, fila, ag, resultados, meusJogos] = await Promise.all([
    buscarJogos(db, boloes.map(b => b.id)).catch(falhou('jogos')),
    buscarFila(db, boloes).catch(falhou('fila')),
    statusAgendador().catch(falhou('agendador')),
    Promise.all(boloes.map((b, i) => i < 12 ? consultarResultado(b) : Promise.resolve<Resultado>({ estado: sorteioPassou(b) ? 'indisponivel' : 'futuro' }))),
    participante ? buscarMeusJogos(db, acesso?.tel, boloes).catch(falhou('meus jogos')) : undefined,
  ])

  let recebidoTotal = 0
  const contests = boloes.map((b, i): ContestSummary => {
    const meus = jogos?.filter(j => Number(j.bolao_id) === Number(b.id)) ?? null
    const fin = meus && resumoFinanceiro(meus, b.valor_cota)
    recebidoTotal += fin?.receivedAmount ?? 0
    const conf = conferenciaDe(b, fila ?? new Set(), ag)
    return {
      poolId: b.id, modality: b.modalidade, contestNumber: String(b.concurso), specialName: b.descricao || undefined,
      estimatedPrize: Number(b.valor_premio_inicial) || 0, drawDate: b.data_sorteio, drawTime: b.hora_sorteio?.slice(0, 5) ?? null,
      drawAt: instanteSorteio(b)?.toISOString() ?? null, registrationDeadline: prazoApostas(b)?.toISOString() ?? null,
      acceptsBets: apostasAbertas(b), shareValue: Number(b.valor_cota) || 0,
      totalGames: meus?.length ?? null, totalParticipants: meus && contarParticipantes(meus),
      ...(participante ? {} : { totalCollected: fin?.receivedAmount ?? null }),
      status: situacaoConcurso(b, resultados[i], conf),
      ...(admin && fin ? { financial: fin } : {}),
      timeline: linhaDoTempo(b, meus, resultados[i], conf).filter(e => !participante || e.id !== 'pagamentos'),
    }
  })

  const corpo: DashboardData = {
    admin,
    emailLogin: !!user,
    summary: {
      activePools: boloes.filter(b => b.status === 'aberto').length,
      registeredGames: jogos?.length ?? null,
      participants: jogos && contarParticipantes(jogos),
      ...(participante ? {} : { totalCollected: jogos && Math.round(recebidoTotal * 100) / 100 }),
    },
    contests,
    ...(admin ? { services: await servicos(ag) } : {}),
    ...(participante ? { myGames: meusJogos } : {}),
    options: todos.map(b => ({ id: b.id, modality: b.modalidade, contest: String(b.concurso), name: b.descricao || `${b.modalidade} ${b.concurso}`, status: b.status })),
    updatedAt: new Date().toISOString(),
  }
  return NextResponse.json(corpo, { headers: { 'Cache-Control': 'no-store' } })
}
