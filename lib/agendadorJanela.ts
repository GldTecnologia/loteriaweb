// lib/agendadorJanela.ts — regras de horário do agendador (sem dependências, testável)

export interface ConfigAgendador {
  ativo: boolean
  dias_semana: string     // "0,1,2,3,4,5,6" (0 = domingo)
  hora_inicio: string     // "21:30"
  hora_fim: string        // "23:59"
  intervalo_min: number   // 10
  repescagem_ate: string  // "12:00" ou "" para desligar
}

export const CONFIG_PADRAO: ConfigAgendador = {
  ativo: true,
  dias_semana: '0,1,2,3,4,5,6',
  hora_inicio: '21:30',
  hora_fim: '23:59',
  intervalo_min: 10,
  repescagem_ate: '12:00',
}

// ─── Hora de Brasília ─────────────────────────────────────────────────────────

function agoraSP(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(d).map(x => [x.type, x.value]))
  const dia = ({ Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 } as Record<string, number>)[p.weekday]
  const hh = p.hour === '24' ? '00' : p.hour
  return { dia, hhmm: `${hh}:${p.minute}` }
}

function diasSet(dias: string): Set<number> {
  return new Set(String(dias).split(/[,; ]+/).map(n => parseInt(n, 10)).filter(n => n >= 0 && n <= 6))
}

export function horaValida(h: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(h)
}

/** Decide se roda agora e qual dia é a referência ("hoje é dia de conferir?"). */
export function janelaAtual(cfg: ConfigAgendador, agora = new Date()):
  { dentro: boolean; referencia: Date; tipo: 'noite' | 'repescagem' | null } {
  const { dia, hhmm } = agoraSP(agora)
  const dias = diasSet(cfg.dias_semana)
  if (dias.has(dia) && hhmm >= cfg.hora_inicio && hhmm <= cfg.hora_fim) {
    return { dentro: true, referencia: agora, tipo: 'noite' }
  }
  const ontem = (dia + 6) % 7
  if (cfg.repescagem_ate && hhmm < cfg.repescagem_ate && hhmm < cfg.hora_inicio && dias.has(ontem)) {
    return { dentro: true, referencia: new Date(agora.getTime() - 24 * 3600 * 1000), tipo: 'repescagem' }
  }
  return { dentro: false, referencia: agora, tipo: null }
}
