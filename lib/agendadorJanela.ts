// lib/agendadorJanela.ts — regras de horário do agendador (sem dependências, testável)
//
// Vários agendamentos, cada um com seus dias/horários. Ex.:
//   "Seg a Qui"  → 1,2,3,4  22:30–23:59
//   "Sexta"      → 5        21:30–23:59
//   "Domingo"    → 0        14:00–18:00

export interface Agendamento {
  id: string
  nome: string
  ativo: boolean
  dias_semana: string     // "1,2,3,4" (0 = domingo … 6 = sábado)
  hora_inicio: string     // "22:30"
  hora_fim: string        // "23:59"
  intervalo_min: number   // repetir a cada N minutos dentro da janela
  repescagem_ate: string  // manhã seguinte: continua até essa hora ("" = desliga)
  conferir_feriados?: boolean  // true = confere também em feriado nacional (ausente = não confere)
}

export interface ConfigAgendador {
  ativo: boolean                 // liga/desliga geral
  agendamentos: Agendamento[]
}

export const AGENDAMENTO_PADRAO: Agendamento = {
  id: 'padrao',
  nome: 'Todos os dias',
  ativo: true,
  dias_semana: '0,1,2,3,4,5,6',
  hora_inicio: '21:30',
  hora_fim: '23:59',
  intervalo_min: 10,
  repescagem_ate: '12:00',
  conferir_feriados: false,
}

export const CONFIG_PADRAO: ConfigAgendador = { ativo: true, agendamentos: [AGENDAMENTO_PADRAO] }

export const NOMES_DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

// ─── Hora de Brasília ─────────────────────────────────────────────────────────

function agoraSP(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(d).map(x => [x.type, x.value]))
  const dia = ({ Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 } as Record<string, number>)[p.weekday]
  const hh = p.hour === '24' ? '00' : p.hour
  return { dia, hhmm: `${hh}:${p.minute}` }
}

export function diasSet(dias: string): Set<number> {
  return new Set(String(dias).split(/[,; ]+/).map(n => parseInt(n, 10)).filter(n => n >= 0 && n <= 6))
}

export function horaValida(h: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(h)
}

export interface Janela {
  dentro: boolean
  referencia: Date
  tipo: 'janela' | 'repescagem' | null
  agendamento: Agendamento | null
}

/**
 * Decide se roda agora, por qual agendamento e qual é o dia de referência.
 * 1º procura um agendamento cuja janela de HOJE está aberta;
 * senão, um agendamento de ONTEM cuja repescagem ainda vale (referência = ontem).
 */
export function janelaAtual(cfg: ConfigAgendador, agora = new Date()): Janela {
  const fora: Janela = { dentro: false, referencia: agora, tipo: null, agendamento: null }
  if (!cfg.ativo) return fora
  const { dia, hhmm } = agoraSP(agora)
  const ativos = cfg.agendamentos.filter(a => a.ativo)

  const hoje = ativos.find(a => diasSet(a.dias_semana).has(dia) && hhmm >= a.hora_inicio && hhmm <= a.hora_fim)
  if (hoje) return { dentro: true, referencia: agora, tipo: 'janela', agendamento: hoje }

  const ontem = (dia + 6) % 7
  const resp = ativos.find(a => a.repescagem_ate && diasSet(a.dias_semana).has(ontem) && hhmm < a.repescagem_ate)
  if (resp) {
    return { dentro: true, referencia: new Date(agora.getTime() - 24 * 3600 * 1000), tipo: 'repescagem', agendamento: resp }
  }
  return fora
}

/** Início da próxima janela (Brasília), ou null se nada estiver ligado. */
export function proximaJanela(cfg: ConfigAgendador, agora = new Date()): Date | null {
  if (!cfg.ativo) return null
  const inicios = cfg.agendamentos.filter(a => a.ativo).flatMap(a => Array.from({ length: 8 }, (_, i) => {
    const d = new Date(agora.getTime() + i * 86_400_000)
    if (!diasSet(a.dias_semana).has(agoraSP(d).dia)) return []
    const data = d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
    const inicio = new Date(`${data}T${a.hora_inicio}:00-03:00`)
    return inicio > agora ? [inicio] : []
  }).flat())
  return inicios.sort((a, b) => a.getTime() - b.getTime())[0] ?? null
}

/** Execução manual: confere em feriado se algum agendamento ativo do dia de referência permitir. */
export function confereFeriadoNoDia(cfg: ConfigAgendador, referencia = new Date()): boolean {
  const { dia } = agoraSP(referencia)
  return cfg.agendamentos.some(a => a.ativo && !!a.conferir_feriados && diasSet(a.dias_semana).has(dia))
}

/** Valida um agendamento; retorna a mensagem de erro ou null. */
export function validarAgendamento(a: Agendamento): string | null {
  const nome = a.nome?.trim() || 'Agendamento'
  if (!diasSet(a.dias_semana).size) return `${nome}: escolha ao menos um dia`
  if (!horaValida(a.hora_inicio) || !horaValida(a.hora_fim)) return `${nome}: horário inválido (use HH:MM)`
  if (a.hora_inicio > a.hora_fim) return `${nome}: início deve ser antes do fim (a janela não atravessa a meia-noite; use a repescagem)`
  if (a.repescagem_ate && !horaValida(a.repescagem_ate)) return `${nome}: horário da repescagem inválido`
  if (!Number.isInteger(a.intervalo_min) || a.intervalo_min < 1 || a.intervalo_min > 180) return `${nome}: intervalo deve ser de 1 a 180 minutos`
  return null
}

/** "1,2,3,4" → "Seg a Qui"; "0,5" → "Dom, Sex" */
export function descreverDias(dias: string): string {
  const d = [...diasSet(dias)].sort()
  if (d.length === 7) return 'Todos os dias'
  const seq = d.length > 2 && d.every((v, i) => i === 0 || v === d[i - 1] + 1)
  return seq ? `${NOMES_DIAS[d[0]]} a ${NOMES_DIAS[d[d.length - 1]]}` : d.map(i => NOMES_DIAS[i]).join(', ')
}
