// lib/agendador.ts — agendador interno da conferência (substitui o cron do Linux)
//
// A cada minuto verifica se está dentro da janela configurada na plataforma
// (tela /agendador → tabela agendador_conferencia). Dentro da janela, roda a
// conferência a cada `intervalo_min` minutos até a Caixa publicar o resultado
// OFICIAL (dezenas + rateio). Na "repescagem" da manhã seguinte continua tentando
// o sorteio da noite anterior.

import { createAdminClient } from './supabase/admin'
import { executarConferencia, type ItemResumo } from './confAutomatico'

import { CONFIG_PADRAO, janelaAtual, type ConfigAgendador } from './agendadorJanela'
export { CONFIG_PADRAO, janelaAtual, horaValida, type ConfigAgendador } from './agendadorJanela'

interface EstadoAgendador {
  iniciado: boolean
  timer: ReturnType<typeof setInterval> | null
  ultimaTentativa: number
  ultimaExecucao: string | null
  ultimaOrigem: string | null
  ultimoResumo: ItemResumo[] | null
  tabelaExiste: boolean
}

declare global {
  var _agendador: EstadoAgendador | undefined
}

function estado(): EstadoAgendador {
  if (!global._agendador) {
    global._agendador = {
      iniciado: false, timer: null, ultimaTentativa: 0,
      ultimaExecucao: null, ultimaOrigem: null, ultimoResumo: null, tabelaExiste: true,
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
    return {
      ativo: !!data.ativo,
      dias_semana: data.dias_semana ?? CONFIG_PADRAO.dias_semana,
      hora_inicio: data.hora_inicio ?? CONFIG_PADRAO.hora_inicio,
      hora_fim: data.hora_fim ?? CONFIG_PADRAO.hora_fim,
      intervalo_min: Number(data.intervalo_min) || CONFIG_PADRAO.intervalo_min,
      repescagem_ate: data.repescagem_ate ?? '',
    }
  } catch (e) {
    if (/agendador_conferencia/.test((e as Error).message)) st.tabelaExiste = false
    return CONFIG_PADRAO
  }
}

export async function salvarConfig(cfg: ConfigAgendador) {
  const { error } = await createAdminClient().from('agendador_conferencia')
    .upsert({ id: 1, ...cfg, updated_at: new Date().toISOString() })
  if (error) throw error
}

// ─── Execução ─────────────────────────────────────────────────────────────────

export async function rodarAgora(origem: string, referencia = new Date()) {
  const st = estado()
  st.ultimaTentativa = Date.now()
  const r = await executarConferencia({ dataReferencia: referencia })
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
    if (!cfg.ativo) return
    const j = janelaAtual(cfg)
    if (!j.dentro) return
    if (Date.now() - st.ultimaTentativa < cfg.intervalo_min * 60_000) return
    console.log(`[AGENDADOR] ⏰ Conferência automática (${j.tipo})`)
    await rodarAgora(`agendador:${j.tipo}`, j.referencia)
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
    habilitadoNoAmbiente: agendadorHabilitadoNoAmbiente(),
    rodando: global._conf?.rodando ?? false,
    dentroDaJanela: cfg.ativo && j.dentro,
    tipoJanela: j.tipo,
    ultimaExecucao, ultimaOrigem, ultimoResumo,
  }
}
