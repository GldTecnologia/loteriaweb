// lib/cobrancaMensal.ts — cobrança INDIVIDUAL dos bolões mensais (FAMILIA, MEU, MILIONARIOS TI…)
//
// Na renovação o grupo continua recebendo o resumo (como antes) e, além disso,
// cada participante cadastrado recebe no PRIVADO a mesma mensagem com o PIX dele
// (valor = valor por cota × cotas, txid próprio). O comprovante é lido pelo
// robô de pagamento (lib/roboPagamento.ts), igual ao bolão aberto.

import QRCode from 'qrcode'
import { randomUUID } from 'crypto'
import { createAdminClient } from './supabase/admin'
import { enviarMensagem, enviarImagemBuffer, resolverJid } from './whatsapp'
import { gerarImagemRenovacao } from './gerarImagem'
import { Pix } from './pix'
import { formatBRL } from './utils'

export interface Participante {
  id: number
  nome_grupo: string
  nome: string
  telefone: string
  cotas: number
  ativo: boolean
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const normGrupo = (g: string) => String(g || '').trim().toUpperCase()

export async function listarParticipantes(nomeGrupo: string, somenteAtivos = true): Promise<Participante[]> {
  let q = createAdminClient().from('participantes_grupo').select('*').eq('nome_grupo', normGrupo(nomeGrupo)).order('nome')
  if (somenteAtivos) q = q.eq('ativo', true)
  const { data, error } = await q
  if (error) {
    if (/participantes_grupo/.test(error.message)) return [] // migration ainda não rodada
    throw error
  }
  return (data || []).map(p => ({ ...p, cotas: Number(p.cotas) || 1 })) as Participante[]
}

/** Soma das cotas dos participantes ativos (0 se o grupo não tem cadastro). */
export async function totalCotas(nomeGrupo: string): Promise<number> {
  const ps = await listarParticipantes(nomeGrupo)
  return ps.reduce((s, p) => s + p.cotas, 0)
}

async function chavePix() {
  const { data } = await createAdminClient()
    .from('chave_pix').select('chave, nome, cidade').order('id', { ascending: false }).limit(1)
  return data?.[0] ?? null
}

function novoTxid(): string {
  return randomUUID().replace(/-/g, '').toUpperCase().slice(0, 25)
}

export interface ResumoRenovacao {
  modalidade: string
  nomeGrupo: string
  valorRenov: number
  acumulado: number
  valorPagar: number
  valorPorCota: number
  cicloInicio: number
  cicloFim: number
}

/**
 * Cria uma cobrança por participante ativo e envia no privado.
 * Idempotente: se a cobrança do ciclo já existe para a pessoa, não duplica nem reenvia.
 */
export async function criarCobrancasMensal(r: ResumoRenovacao, opts: { comResumo?: boolean; atraso?: boolean } = {}) {
  const comResumo = opts.comResumo !== false
  const db = createAdminClient()
  const participantes = await listarParticipantes(r.nomeGrupo)
  const resultado = { criadas: 0, enviadas: 0, existentes: 0, semWhatsapp: [] as string[] }
  if (!participantes.length || r.valorPorCota <= 0) return resultado

  const chave = await chavePix()

  for (const p of participantes) {
    const valor = Math.round(r.valorPorCota * p.cotas * 100) / 100
    const txid = novoTxid()
    const waJid = await resolverJid(p.telefone)

    const { data: cob, error } = await db.from('cobrancas').insert({
      origem: 'mensal',
      participante: p.nome,
      telefone: p.telefone,
      wa_jid: waJid,
      valor,
      txid,
      nome_grupo: normGrupo(r.nomeGrupo),
      modalidade: r.modalidade,
      participante_id: p.id,
      ciclo_inicio: r.cicloInicio,
      ciclo_fim: r.cicloFim,
    }).select('*').single()

    if (error) {
      if (/uq_cobrancas_ciclo|duplicate key/i.test(error.message)) { resultado.existentes++; continue }
      console.error(`[MENSAL] Erro ao criar cobrança de ${p.nome}:`, error.message)
      continue
    }
    resultado.criadas++

    if (!waJid) { resultado.semWhatsapp.push(p.nome); continue }

    try {
      await enviarCobrancaIndividual({
        waJid, nome: p.nome, cotas: p.cotas, valor, txid, chave, resumo: comResumo && !opts.atraso ? r : null,
        atraso: opts.atraso ? { dias: 0, modalidade: r.modalidade, nomeGrupo: normGrupo(r.nomeGrupo), cicloInicio: r.cicloInicio, cicloFim: r.cicloFim } : undefined,
      })
      await db.from('cobrancas').update({ mensagens_enviadas: 1, ultima_cobranca_em: new Date().toISOString() }).eq('id', cob.id)
      resultado.enviadas++
    } catch (e) {
      console.error(`[MENSAL] Erro ao enviar para ${p.nome}:`, (e as Error).message)
    }
    await sleep(1500) // não disparar tudo de uma vez no WhatsApp
  }

  console.log(`[MENSAL] ${r.modalidade} ${r.nomeGrupo}: ${resultado.criadas} cobrança(s) criada(s), ${resultado.enviadas} enviada(s)` +
    (resultado.existentes ? `, ${resultado.existentes} já existiam` : '') +
    (resultado.semWhatsapp.length ? `, sem WhatsApp: ${resultado.semWhatsapp.join(', ')}` : ''))
  return resultado
}

async function enviarCobrancaIndividual(a: {
  waJid: string; nome: string; cotas: number; valor: number; txid: string
  chave: { chave: string; nome: string | null; cidade: string | null } | null
  resumo: ResumoRenovacao | null
  atraso?: { dias: number; modalidade: string | null; nomeGrupo: string | null; cicloInicio: number | null; cicloFim: number | null }
}) {
  const primeiroNome = a.nome.split(' ')[0]
  const payload = a.chave
    ? new Pix(a.chave.chave, `Auth:${a.txid.slice(0, 16)}`, a.chave.nome ?? '', a.chave.cidade ?? '', a.txid, a.valor).getPayload()
    : ''
  const qr = payload ? await QRCode.toBuffer(payload, { type: 'png', width: 400, margin: 2 }) as unknown as Buffer : null
  const cotasTxt = a.cotas !== 1 ? ` (${a.cotas} cotas)` : ''

  if (a.resumo) {
    const r = a.resumo
    // Mesma imagem da renovação do grupo, com o valor e o QR desta pessoa
    try {
      const img = await gerarImagemRenovacao({
        nomeGrupo: r.nomeGrupo, modalidade: r.modalidade,
        valorRenov: formatBRL(r.valorRenov), acumulado: formatBRL(r.acumulado),
        valorPagar: formatBRL(r.valorPagar), valorRateio: formatBRL(a.valor),
        temCobranca: true, pixQrBuffer: qr,
      })
      await enviarImagemBuffer(a.waJid, img, `🔄 Renovação ${r.modalidade} · ${r.nomeGrupo}`)
    } catch (e) {
      console.warn('[MENSAL] Imagem de renovação falhou, enviando só texto:', (e as Error).message)
      if (qr) await enviarImagemBuffer(a.waJid, qr, `📷 QR Code PIX — ${formatBRL(a.valor)}`)
    }
    await enviarMensagem(a.waJid, [
      `🔄 *Renovação ${r.modalidade} — ${r.nomeGrupo}*`, ``,
      `📊 *Resumo Financeiro*`,
      `💵 Valor total: ${formatBRL(r.valorRenov)}`,
      `✅ Prêmios acumulados: − ${formatBRL(r.acumulado)}`,
      `💳 Valor a pagar do grupo: ${formatBRL(r.valorPagar)}`, ``,
      `👤 Olá, *${primeiroNome}*! Sua parte: *${formatBRL(a.valor)}*${cotasTxt}`, ``,
      `📲 Pague pelo QR Code acima ou pelo PIX Copia e Cola abaixo e *encaminhe o comprovante aqui* (print ou PDF).`,
      `Eu confiro e confirmo automaticamente ✅`,
    ].join('\n'))
  } else if (a.atraso) {
    const at = a.atraso
    if (qr) await enviarImagemBuffer(a.waJid, qr, `📷 QR Code PIX — ${formatBRL(a.valor)}`)
    await enviarMensagem(a.waJid, [
      `⏰ Olá, *${primeiroNome}*! Seu pagamento do bolão *${[at.modalidade, at.nomeGrupo].filter(Boolean).join(' · ')}* está *em atraso${at.dias > 0 ? ` há ${at.dias} dia${at.dias === 1 ? '' : 's'}` : ''}*.`, ``,
      `💰 Sua parte: *${formatBRL(a.valor)}*${cotasTxt}`,
      ...(at.cicloInicio ? [`🎯 Concursos ${at.cicloInicio} a ${at.cicloFim ?? at.cicloInicio}`] : []), ``,
      `📲 Pague pelo QR Code acima ou pelo PIX Copia e Cola abaixo e *encaminhe o comprovante aqui* (print ou PDF).`,
      `Se já pagou, é só mandar o comprovante que eu confirmo na hora ✅`,
    ].join('\n'))
  } else {
    // Reenvio / cobrança avulsa (sem resumo da renovação)
    if (qr) await enviarImagemBuffer(a.waJid, qr, `📷 QR Code PIX — ${formatBRL(a.valor)}`)
    await enviarMensagem(a.waJid, [
      `🔔 Olá, *${primeiroNome}*! Sua parte do bolão: *${formatBRL(a.valor)}*${cotasTxt}`, ``,
      `📲 Pague pelo QR Code acima ou pelo PIX Copia e Cola abaixo e *encaminhe o comprovante aqui* (print ou PDF).`,
      `Eu confiro e confirmo automaticamente ✅`,
    ].join('\n'))
  }
  if (payload) await enviarMensagem(a.waJid, payload)
}

/** Reenvia uma cobrança pendente (mensal) para o participante. */
export async function reenviarCobranca(id: string, opts: { atraso?: boolean } = {}) {
  const db = createAdminClient()
  const { data: c, error } = await db.from('cobrancas').select('*').eq('id', id).single()
  if (error || !c) throw new Error('Cobrança não encontrada')
  if (c.status === 'pago') throw new Error('Cobrança já está paga')
  const waJid = c.wa_jid || await resolverJid(c.telefone)
  if (!waJid) throw new Error('Número sem WhatsApp')
  let cotas = 1
  if (c.participante_id) {
    const { data: p } = await db.from('participantes_grupo').select('cotas').eq('id', c.participante_id).maybeSingle()
    cotas = Number(p?.cotas) || 1
  }
  await enviarCobrancaIndividual({
    waJid, nome: c.participante, cotas, valor: Number(c.valor), txid: c.txid, chave: await chavePix(), resumo: null,
    // Sem escolha explícita: usa o texto de atraso quando já passou do prazo
    atraso: (opts.atraso ?? diasDeAtraso(c.created_at) >= LEMBRETE.aposDias)
      ? { dias: diasDeAtraso(c.created_at), modalidade: c.modalidade, nomeGrupo: c.nome_grupo, cicloInicio: c.ciclo_inicio, cicloFim: c.ciclo_fim }
      : undefined,
  })
  await db.from('cobrancas').update({
    wa_jid: waJid, mensagens_enviadas: (c.mensagens_enviadas || 0) + 1, ultima_cobranca_em: new Date().toISOString(),
  }).eq('id', id)
}

/** Cobrança avulsa para todos os participantes ativos (ex.: teste ou ajuste fora da renovação). */
export async function gerarCobrancaAvulsa(nomeGrupo: string, modalidade: string, valorPorCota: number, atraso = false) {
  const db = createAdminClient()
  const { data: cfg } = await db.from('jogos_mensal').select('concurso_inicio, concurso_fim')
    .eq('nome_grupo', normGrupo(nomeGrupo)).eq('modalidade', modalidade).eq('status', 'A').limit(1)
  const inicio = Number(cfg?.[0]?.concurso_inicio) || 0
  const fim = Number(cfg?.[0]?.concurso_fim) || inicio
  const participantes = await listarParticipantes(nomeGrupo)
  const total = participantes.reduce((s, p) => s + p.cotas, 0) * valorPorCota
  return criarCobrancasMensal({
    modalidade, nomeGrupo, valorRenov: total, acumulado: 0, valorPagar: total,
    valorPorCota, cicloInicio: inicio, cicloFim: fim,
  }, { comResumo: false, atraso })
}

// ─── Lembretes de atraso ─────────────────────────────────────────────────────
// Cobrança mensal PENDENTE (não em revisão) com mais de LEMBRETE_APOS_DIAS desde a
// criação recebe lembrete a cada LEMBRETE_INTERVALO_DIAS, no máximo LEMBRETE_MAX vezes,
// entre LEMBRETE_HORA_INICIO e LEMBRETE_HORA_FIM (Brasília).
export const LEMBRETE = { aposDias: 2, intervaloDias: 2, max: 3, horaInicio: 10, horaFim: 20 }
const DIA = 86_400_000

export function diasDeAtraso(createdAt: string, agora = Date.now()): number {
  return Math.floor((agora - new Date(createdAt).getTime()) / DIA)
}

function horaSP(d = new Date()): number {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23' }).format(d))
}

export async function enviarLembretesAtraso(opts: { ignorarHorario?: boolean } = {}) {
  const r = { enviados: 0, erros: 0 }
  if (!opts.ignorarHorario) {
    const h = horaSP()
    if (h < LEMBRETE.horaInicio || h >= LEMBRETE.horaFim) return r
  }
  const db = createAdminClient()
  const agora = Date.now()
  const { data, error } = await db.from('cobrancas').select('*')
    .eq('origem', 'mensal').eq('status', 'pendente')
    .lte('created_at', new Date(agora - LEMBRETE.aposDias * DIA).toISOString())
    .lt('mensagens_enviadas', 1 + LEMBRETE.max)
    .limit(200)
  if (error) { if (!/nome_grupo|participante_id/.test(error.message)) console.error('[LEMBRETE]', error.message); return r }

  const chave = await chavePix()
  for (const c of data || []) {
    const ultima = c.ultima_cobranca_em ? new Date(c.ultima_cobranca_em).getTime() : 0
    if (agora - ultima < LEMBRETE.intervaloDias * DIA - 30 * 60_000) continue
    try {
      const waJid = c.wa_jid || await resolverJid(c.telefone)
      if (!waJid) continue
      let cotas = 1
      if (c.participante_id) {
        const { data: p } = await db.from('participantes_grupo').select('cotas, ativo').eq('id', c.participante_id).maybeSingle()
        if (p && p.ativo === false) continue
        cotas = Number(p?.cotas) || 1
      }
      await enviarCobrancaIndividual({
        waJid, nome: c.participante, cotas, valor: Number(c.valor), txid: c.txid, chave, resumo: null,
        atraso: { dias: diasDeAtraso(c.created_at, agora), modalidade: c.modalidade, nomeGrupo: c.nome_grupo, cicloInicio: c.ciclo_inicio, cicloFim: c.ciclo_fim },
      })
      await db.from('cobrancas').update({
        wa_jid: waJid, mensagens_enviadas: (c.mensagens_enviadas || 0) + 1, ultima_cobranca_em: new Date().toISOString(),
      }).eq('id', c.id)
      r.enviados++
      console.log(`[LEMBRETE] ⏰ ${c.participante} (${c.nome_grupo}) — atraso ${diasDeAtraso(c.created_at, agora)} dia(s), lembrete ${(c.mensagens_enviadas || 1)}/${LEMBRETE.max}`)
    } catch (e) {
      r.erros++
      console.error(`[LEMBRETE] Erro com ${c.participante}:`, (e as Error).message)
    }
    await sleep(3000)
  }
  return r
}
