// lib/dashboard.ts — cálculos do Dashboard (sem banco nem rede, testável)
//
// Regra de cobrança existente (lib/utils.ts → valorLote): em cada lote (codigo_autenticacao),
// cada participante paga 1 cota, não importa quantos jogos tenha.

import type { Bolao } from '@/types'
import type { FinancialSummary, SituacaoConcurso, TimelineStep } from '@/types/dashboard'
import { apostasAbertas, formatarPrazo, prazoApostas } from './utils'

export interface JogoResumo {
  bolao_id: number
  participante: string
  codigo_autenticacao: string | null
  status_pagamento: string
}

export type Resultado = { estado: 'futuro' | 'nao_publicado' | 'indisponivel' } | { estado: 'publicado'; data: string }
export type Conferencia = { estado: 'conferido'; em?: string } | { estado: 'na_fila' | 'executando' | 'erro' | 'sem_registro' }

export const nomeChave = (nome: string) => String(nome ?? '').trim().replace(/\s+/g, ' ').toUpperCase()
const centavos = (v: number) => Math.round(v * 100) / 100

/** Previsto, recebido e pendente. Cota com parte dos jogos paga conta proporcionalmente, como em Relatórios. */
export function resumoFinanceiro(jogos: JogoResumo[], valorCota: number): FinancialSummary {
  const cotas = new Map<string, { pessoa: string; total: number; pagos: number }>()
  for (const j of jogos) {
    const pessoa = nomeChave(j.participante)
    const chave = `${j.codigo_autenticacao ?? ''}|${pessoa}`
    const c = cotas.get(chave) ?? { pessoa, total: 0, pagos: 0 }
    c.total++
    if (j.status_pagamento === 'pago') c.pagos++
    cotas.set(chave, c)
  }
  const valor = Number(valorCota) || 0
  let recebido = 0
  const quitado = new Map<string, boolean>()
  for (const c of cotas.values()) {
    recebido += valor * (c.pagos / c.total)
    quitado.set(c.pessoa, (quitado.get(c.pessoa) ?? true) && c.pagos === c.total)
  }
  const previsto = centavos(valor * cotas.size)
  recebido = centavos(recebido)
  const confirmados = [...quitado.values()].filter(Boolean).length
  return {
    expectedAmount: previsto,
    receivedAmount: recebido,
    pendingAmount: centavos(previsto - recebido),
    confirmedParticipants: confirmados,
    pendingParticipants: quitado.size - confirmados,
    receiptPercentage: previsto > 0 ? Math.round((recebido / previsto) * 1000) / 10 : 0,
  }
}

export const contarParticipantes = (jogos: JogoResumo[]) => new Set(jogos.map(j => nomeChave(j.participante))).size

/** Instante do sorteio (Brasília), ou null sem horário cadastrado. */
export function instanteSorteio(b: Pick<Bolao, 'data_sorteio' | 'hora_sorteio'>): Date | null {
  if (!b.data_sorteio || !b.hora_sorteio) return null
  const d = new Date(`${b.data_sorteio.slice(0, 10)}T${b.hora_sorteio.slice(0, 5)}:00-03:00`)
  return isNaN(d.getTime()) ? null : d
}

/** Sem horário cadastrado, só considera passado depois do fim do dia. */
export function sorteioPassou(b: Bolao, agora = new Date()): boolean {
  const d = instanteSorteio(b) ?? new Date(`${String(b.data_sorteio).slice(0, 10)}T23:59:59-03:00`)
  return agora >= d
}

export function situacaoConcurso(b: Bolao, r: Resultado, c: Conferencia, agora = new Date()): SituacaoConcurso {
  if (c.estado === 'conferido') return 'conferido'
  if (b.status === 'sorteado') return 'finalizado'
  if (r.estado === 'publicado') {
    if (c.estado === 'executando') return 'em_conferencia'
    return c.estado === 'na_fila' || c.estado === 'erro' ? 'aguardando_conferencia' : 'resultado_disponivel'
  }
  if (sorteioPassou(b, agora)) return 'aguardando_resultado'
  if (b.status !== 'aberto') return 'encerrado'
  return apostasAbertas(b, agora) ? 'aberto' : 'aguardando_sorteio'
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/** Cada etapa olha só o próprio registro: a seguinte ter começado não conclui a anterior. */
export function linhaDoTempo(b: Bolao, jogos: JogoResumo[] | null, r: Resultado, c: Conferencia, agora = new Date()): TimelineStep[] {
  const prazo = prazoApostas(b)
  const abertas = apostasAbertas(b, agora)
  const passou = sorteioPassou(b, agora)
  const sorteio = instanteSorteio(b)
  const etapas: TimelineStep[] = [
    { id: 'abertura', title: 'Abertura do bolão', status: 'completed', completedAt: b.created_at },
  ]

  if (!jogos) {
    etapas.push(
      { id: 'apostas', title: 'Registro das apostas', status: 'unavailable' },
      { id: 'pagamentos', title: 'Confirmação dos pagamentos', status: 'unavailable' },
    )
  } else {
    const pessoas = contarParticipantes(jogos)
    const f = resumoFinanceiro(jogos, b.valor_cota)
    etapas.push({
      id: 'apostas', title: 'Registro das apostas',
      status: abertas ? 'in_progress' : jogos.length ? 'completed' : 'pending',
      description: jogos.length
        ? `${plural(jogos.length, 'jogo', 'jogos')} de ${plural(pessoas, 'participante', 'participantes')}`
        : 'Nenhum jogo registrado',
    }, {
      id: 'pagamentos', title: 'Confirmação dos pagamentos',
      status: !jogos.length ? 'pending' : !f.pendingParticipants ? 'completed' : f.receivedAmount > 0 ? 'in_progress' : 'waiting',
      description: jogos.length ? `${f.confirmedParticipants} de ${plural(pessoas, 'participante confirmado', 'participantes confirmados')}` : undefined,
    })
  }

  etapas.push(b.status !== 'aberto'
    ? { id: 'encerramento', title: 'Encerramento das apostas', status: 'completed', ...(prazo && prazo <= agora ? { completedAt: prazo.toISOString() } : {}) }
    : abertas
      ? { id: 'encerramento', title: 'Encerramento das apostas', status: 'waiting', description: prazo ? `Previsto para ${formatarPrazo(prazo)}` : 'Sem prazo cadastrado' }
      : { id: 'encerramento', title: 'Encerramento das apostas', status: 'completed', completedAt: prazo?.toISOString() })

  etapas.push(r.estado === 'publicado'
    ? { id: 'sorteio', title: 'Realização do sorteio', status: 'completed', description: `Resultado publicado pela CAIXA em ${r.data}` }
    : r.estado === 'indisponivel'
      ? { id: 'sorteio', title: 'Realização do sorteio', status: 'unavailable', description: 'Não foi possível consultar o resultado' }
      : passou
        ? { id: 'sorteio', title: 'Realização do sorteio', status: 'waiting', description: 'Aguardando resultado oficial' }
        : { id: 'sorteio', title: 'Realização do sorteio', status: 'pending', description: sorteio ? `Previsto para ${formatarPrazo(sorteio)}` : undefined })

  const conf = { id: 'conferencia', title: 'Conferência automática' }
  etapas.push(
    c.estado === 'conferido' ? { ...conf, status: 'completed', completedAt: c.em }
      : c.estado === 'erro' ? { ...conf, status: 'error', description: 'A última execução falhou' }
        : c.estado === 'executando' ? { ...conf, status: 'in_progress', description: 'Em execução' }
          : c.estado === 'na_fila' ? { ...conf, status: r.estado === 'publicado' ? 'waiting' : 'pending', description: 'Na fila da conferência' }
            : passou ? { ...conf, status: 'unavailable', description: 'Sem registro de conferência deste bolão' }
              : { ...conf, status: 'pending', description: 'Bolão ainda não sincronizado para conferência' })

  // O envio ao grupo não fica registrado no banco: nunca afirmar que foi divulgado
  etapas.push({
    id: 'divulgacao', title: 'Divulgação dos resultados',
    ...(passou ? { status: 'unavailable' as const, description: 'O envio ao grupo não fica registrado' } : { status: 'pending' as const }),
  })
  return etapas
}
