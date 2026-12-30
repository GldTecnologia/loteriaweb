// lib/mensagensHorario.ts — regras de data/hora das mensagens agendadas (sem dependências, testável)

export interface GrupoWa { jid: string; nome: string }

export interface MensagemAgendada {
  id: string
  titulo: string
  texto: string
  grupos: GrupoWa[]
  tipo: 'semanal' | 'datas'
  dias_semana: string        // semanal: "1,2,3" (0 = domingo … 6 = sábado)
  data_fim: string | null    // semanal: último dia "AAAA-MM-DD"
  datas: string[]            // datas: ["2026-12-31"]
  horarios: string[]         // ["09:00", "18:00"] (Brasília)
  ativo: boolean
  updated_at?: string
}

/** Se o servidor/WhatsApp estava fora no horário, ainda envia até N minutos depois. */
export const TOLERANCIA_MIN = 15

const DIAS_EXTENSO = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']

export function partesSP(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(d).map(x => [x.type, x.value]))
  return { data: `${p.year}-${p.month}-${p.day}`, hhmm: `${p.hour}:${p.minute}` }
}

/** Instante de um dia/hora de Brasília (sem horário de verão desde 2019). */
export function instante(data: string, hhmm: string): Date {
  return new Date(`${data}T${hhmm}:00-03:00`)
}

function diaSemana(data: string): number {
  return new Date(`${data}T12:00:00Z`).getUTCDay()
}

function somarDias(data: string, n: number): string {
  return new Date(Date.parse(`${data}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
}

export function valeNoDia(m: MensagemAgendada, data: string): boolean {
  if (m.tipo === 'datas') return m.datas.includes(data)
  if (m.data_fim && data > m.data_fim) return false
  return m.dias_semana.split(',').filter(Boolean).map(Number).includes(diaSemana(data))
}

export interface Slot { slot: string; atrasoMin: number }

/**
 * Horários que devem ser disparados agora. Ignora os anteriores à última alteração:
 * salvar às 18:05 uma mensagem das 18:00 não dispara na hora.
 */
export function slotsDevidos(m: MensagemAgendada, agora = new Date()): Slot[] {
  const { data } = partesSP(agora)
  if (!m.ativo || !valeNoDia(m, data)) return []
  const alterada = m.updated_at ? Date.parse(m.updated_at) : 0
  return m.horarios.flatMap(h => {
    const quando = instante(data, h).getTime()
    const atrasoMin = Math.floor((agora.getTime() - quando) / 60_000)
    if (atrasoMin < 0 || atrasoMin > TOLERANCIA_MIN || quando < alterada) return []
    return [{ slot: `${data} ${h}`, atrasoMin }]
  })
}

/** Próximo disparo, ou null se não houver mais nenhum. */
export function proximoEnvio(m: MensagemAgendada, agora = new Date()): Date | null {
  if (!m.ativo) return null
  const hoje = partesSP(agora).data
  const dias = m.tipo === 'datas' ? [...m.datas].sort() : Array.from({ length: 8 }, (_, i) => somarDias(hoje, i))
  for (const d of dias) {
    if (!valeNoDia(m, d)) continue
    for (const h of [...m.horarios].sort()) {
      const q = instante(d, h)
      if (q > agora) return q
    }
  }
  return null
}

/** Troca {data}, {dia} e {hora} pelos valores do momento do envio. */
export function aplicarVariaveis(texto: string, agora = new Date()): string {
  const { data, hhmm } = partesSP(agora)
  const [a, m, d] = data.split('-')
  return texto
    .replace(/\{data\}/gi, `${d}/${m}/${a}`)
    .replace(/\{dia\}/gi, DIAS_EXTENSO[diaSemana(data)])
    .replace(/\{hora\}/gi, hhmm)
}

function dataValida(d: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(`${d}T12:00:00Z`)) && somarDias(d, 0) === d
}

/** Limpa os dados recebidos da tela. Lança Error com a mensagem para o usuário. */
export function normalizarMensagem(b: Partial<MensagemAgendada>): Omit<MensagemAgendada, 'id' | 'updated_at'> {
  const lista = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map(String))].sort()
  const titulo = String(b.titulo ?? '').trim().slice(0, 80)
  const texto = String(b.texto ?? '').replace(/\r\n/g, '\n').trim()
  const tipo = b.tipo === 'datas' ? 'datas' as const : 'semanal' as const
  const horarios = lista(b.horarios)
  const datas = tipo === 'datas' ? lista(b.datas) : []
  const dias = tipo === 'semanal' ? lista(String(b.dias_semana ?? '').split(',')).filter(d => /^[0-6]$/.test(d)) : []
  const data_fim = tipo === 'semanal' && b.data_fim ? String(b.data_fim) : null
  const grupos = [...new Map((Array.isArray(b.grupos) ? b.grupos : [])
    .map(g => ({ jid: String(g?.jid ?? ''), nome: String(g?.nome ?? '').slice(0, 120) }))
    .map(g => [g.jid, g])).values()]

  if (!titulo) throw new Error('Informe um título')
  if (!texto) throw new Error('Escreva a mensagem')
  if (texto.length > 10_000) throw new Error('Mensagem muito longa (máximo 10.000 caracteres)')
  if (!grupos.length) throw new Error('Escolha ao menos um grupo')
  if (grupos.some(g => !/^[\d-]+@g\.us$/.test(g.jid))) throw new Error('Grupo inválido')
  if (!horarios.length) throw new Error('Informe ao menos um horário')
  if (horarios.some(h => !/^([01]\d|2[0-3]):[0-5]\d$/.test(h))) throw new Error('Horário inválido (use HH:MM)')
  if (tipo === 'semanal' && !dias.length) throw new Error('Escolha ao menos um dia da semana')
  if (tipo === 'datas' && !datas.length) throw new Error('Informe ao menos uma data')
  if ([...datas, ...(data_fim ? [data_fim] : [])].some(d => !dataValida(d))) throw new Error('Data inválida')

  return { titulo, texto, grupos, tipo, dias_semana: dias.join(','), data_fim, datas, horarios, ativo: b.ativo !== false }
}
