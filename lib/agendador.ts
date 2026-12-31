// lib/agendador.ts — agendador interno da conferência (substitui o cron do Linux)
//
// A cada minuto verifica se está dentro da janela configurada na plataforma
// (tela /agendador → tabela agendador_conferencia). Dentro da janela, roda a
// conferência a cada `intervalo_min` minutos até a Caixa publicar o resultado
// OFICIAL (dezenas + rateio). Na "repescagem" da manhã seguinte continua tentando
// o sorteio da noite anterior.

import { createAdminClient } from './supabase/admin'
import { executarConferencia, type ItemResumo } from './confAutomatico'

import { CONFIG_PADRAO, janelaAtual, confereFeriadoNoDia, descreverDias, type ConfigAgendador, type Agendamento } from './agendadorJanela'
export { CONFIG_PADRAO, janelaAtual, validarAgendamento, type ConfigAgendador, type Agendamento } from './agendadorJanela'

interface EstadoAgendador {
  iniciado: boolean
  timer: ReturnType<typeof setInterval> | null
  ultimaTentativa: number
  ultimaExecucao: string | null
  ultimaOrigem: string | null
  ultimoResumo: ItemResumo[] | null
  tabelaExiste: boolean
  colunaAgendamentos: boolean   // MIGRATION_AGENDADOR.sql (parte 2) já rodada?
}

declare global {
  var _agendador: EstadoAgendador | undefined
}

function estado(): EstadoAgendador {
  if (!global._agendador) {
    global._agendador = {
      iniciado: false, timer: null, ultimaTentativa: 0,
      ultimaExecucao: null, ultimaOrigem: null, ultimoResumo: null, tabelaExiste: true, colunaAgendamentos: true,
    }
  }
  return global._agendador
}

/** Liga só em produção, salvo CONFERENCIA_AGENDADOR=on|off. Evita que o ambiente local confira e mande mensagem. */
export function agendadorHabilitadoNoAmbiente(): boolean {
  const env = (process.env.CONFERENCIA_AGENDADOR || '').toLowerCase()
  if (env === 'on') return true
  if (env === 'off') return false
  return process.env.NODE_ENV === 'production'
}

// ─── Config no banco ──────────────────────────────────────────────────────────

export async function lerConfig(): Promise<ConfigAgendador> {
  const st = estado()
  try {
    const { data, error } = await createAdminClient()
      .from('agendador_conferencia').select('*').eq('id', 1).maybeSingle()
    if (error) throw error
    st.tabelaExiste = true
    if (!data) return CONFIG_PADRAO
    st.colunaAgendamentos = 'agendamentos' in data
    if (Array.isArray(data.agendamentos) && data.agendamentos.length) {
      return { ativo: !!data.ativo, agendamentos: data.agendamentos as Agendamento[] }
    }
    // Formato antigo (um horário só) → vira o 1º agendamento da lista
    const dias = data.dias_semana ?? '0,1,2,3,4,5,6'
    return {
      ativo: !!data.ativo,
      agendamentos: [{
        id: 'padrao',
        nome: descreverDias(dias),
        ativo: true,
        dias_semana: dias,
        hora_inicio: data.hora_inicio ?? '21:30',
        hora_fim: data.hora_fim ?? '23:59',
        intervalo_min: Number(data.intervalo_min) || 10,
        repescagem_ate: data.repescagem_ate ?? '',
      }],
    }
  } catch (e) {
    if (/agendador_conferencia/.test((e as Error).message)) st.tabelaExiste = false
    return CONFIG_PADRAO
  }
}

export async function salvarConfig(cfg: ConfigAgendador) {
  const { error } = await createAdminClient().from('agendador_conferencia')
    .upsert({ id: 1, ativo: cfg.ativo, agendamentos: cfg.agendamentos, updated_at: new Date().toISOString() })
  if (error) {
    if (/agendamentos/.test(error.message)) {
      throw new Error('Rode no Supabase: alter table public.agendador_conferencia add column if not exists agendamentos jsonb;')
    }
    throw error
  }
}

// ─── Execução ─────────────────────────────────────────────────────────────────

/** Sem `conferirFeriados` (execução manual), vale a opção dos agendamentos do dia de referência. */
export async function rodarAgora(origem: string, referencia = new Date(), conferirFeriados?: boolean) {
  const st = estado()
  st.ultimaTentativa = Date.now()
  const r = await executarConferencia({
    dataReferencia: referencia,
    conferirFeriados: conferirFeriados ?? confereFeriadoNoDia(await lerConfig(), referencia),
  })
  if (!r.executou) return r
  st.ultimaExecucao = new Date().toISOString()
  st.ultimaOrigem = origem
  st.ultimoResumo = r.resumo
  try {
    await createAdminClient().from('agendador_conferencia').update({
      ultima_execucao: st.ultimaExecucao, ultima_origem: origem, ultimo_resumo: r.resumo,
    }).eq('id', 1)
  } catch { /* tabela pode não existir ainda */ }
  return r
}

async function tick() {
  const st = estado()
  try {
    const cfg = await lerConfig()
    const j = janelaAtual(cfg)
    if (!j.dentro || !j.agendamento) return
    if (Date.now() - st.ultimaTentativa < j.agendamento.intervalo_min * 60_000) return
    console.log(`[AGENDADOR] ⏰ Conferência automática — ${j.agendamento.nome} (${j.tipo})`)
    await rodarAgora(`agendador:${j.agendamento.nome}:${j.tipo}`, j.referencia, !!j.agendamento.conferir_feriados)
  } catch (e) {
    console.error('[AGENDADOR] Erro:', (e as Error).message)
  }
}

export function iniciarAgendador() {
  const st = estado()
  if (st.iniciado) return
  if (!agendadorHabilitadoNoAmbiente()) {
    console.log('[AGENDADOR] Desligado neste ambiente (defina CONFERENCIA_AGENDADOR=on para forçar).')
    return
  }
  st.iniciado = true
  st.timer = setInterval(tick, 60_000)
  // Lembretes de cobrança mensal em atraso (a cada 15 min; a função respeita 10h–20h e os intervalos)
  const lembretes = () => import('./cobrancaMensal')
    .then(m => m.enviarLembretesAtraso())
    .catch(e => console.error('[LEMBRETE] Falha:', (e as Error).message))
  setInterval(lembretes, 15 * 60_000)
  setTimeout(lembretes, 60_000)
  // Mensagens agendadas para grupos (tela /mensagens)
  const mensagens = () => import('./mensagens')
    .then(m => m.enviarMensagensAgendadas())
    .catch(e => console.error('[MENSAGENS] Falha:', (e as Error).message))
  setInterval(mensagens, 60_000)
  setTimeout(mensagens, 20_000)
  console.log('[AGENDADOR] ✅ Agendador interno da conferência iniciado (verifica a cada 1 min).')
  setTimeout(tick, 15_000) // primeira verificação logo após subir
}

export async function statusAgendador() {
  const st = estado()
  const cfg = await lerConfig()
  let ultimaExecucao = st.ultimaExecucao, ultimaOrigem = st.ultimaOrigem, ultimoResumo = st.ultimoResumo
  if (!ultimaExecucao && st.tabelaExiste) {
    try {
      const { data } = await createAdminClient().from('agendador_conferencia')
        .select('ultima_execucao, ultima_origem, ultimo_resumo').eq('id', 1).maybeSingle()
      if (data) { ultimaExecucao = data.ultima_execucao; ultimaOrigem = data.ultima_origem; ultimoResumo = data.ultimo_resumo }
    } catch { /* */ }
  }
  const j = janelaAtual(cfg)
  return {
    config: cfg,
    tabelaExiste: st.tabelaExiste,
    colunaAgendamentos: st.colunaAgendamentos,
    habilitadoNoAmbiente: agendadorHabilitadoNoAmbiente(),
    iniciado: st.iniciado,
    rodando: global._conf?.rodando ?? false,
    dentroDaJanela: j.dentro,
    tipoJanela: j.tipo,
    agendamentoAtual: j.agendamento?.nome ?? null,
    ultimaExecucao, ultimaOrigem, ultimoResumo,
  }
}
