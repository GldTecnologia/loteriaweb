// lib/mensagens.ts — envio das mensagens agendadas para grupos (tela /mensagens)
//
// O agendador interno chama enviarMensagensAgendadas() a cada minuto. Antes de enviar,
// grava o registro em mensagens_envios (índice único mensagem+grupo+horário): se já
// existe, não envia. Assim um reinício do servidor nunca repete a mensagem no grupo.

import { createAdminClient } from './supabase/admin'
import { enviarMensagemConfirmada, getWaStatus } from './whatsapp'
import { aplicarVariaveis, slotsDevidos, TOLERANCIA_MIN, type GrupoWa, type MensagemAgendada } from './mensagensHorario'

declare global {
  var _mensagensRodando: boolean | undefined
}

export function tabelaAusente(e: { code?: string } | null): boolean {
  return e?.code === 'PGRST205' || e?.code === '42P01'
}

const esperar = (ms: number) => new Promise<void>(r => setTimeout(r, ms))

/** Registra e envia para um grupo. Retorna null se esse horário já tinha sido tratado. */
async function enviarParaGrupo(m: MensagemAgendada, g: GrupoWa, slot: string): Promise<boolean | null> {
  const db = createAdminClient()
  const { data, error } = await db.from('mensagens_envios')
    .insert({ mensagem_id: m.id, jid: g.jid, grupo: g.nome, slot }).select('id').single()
  if (error) {
    if (error.code === '23505') return null
    throw error
  }
  const r = getWaStatus().conectado
    ? await Promise.race([
        enviarMensagemConfirmada(g.jid, aplicarVariaveis(m.texto)).then(ok => ok ? null : 'WhatsApp recusou o envio'),
        esperar(60_000).then(() => 'sem confirmação do WhatsApp'),
      ])
    : 'WhatsApp desconectado'
  const { error: errStatus } = await db.from('mensagens_envios')
    .update({ status: r ? 'erro' : 'enviado', detalhe: r }).eq('id', data.id)
  if (errStatus) console.error('[MENSAGENS] Falha ao gravar status:', errStatus.message)
  console.log(`[MENSAGENS] ${r ? `❌ ${r}` : '📤 enviada'} — "${m.titulo}" → ${g.nome} (${slot})`)
  return !r
}

export async function enviarMensagensAgendadas() {
  if (global._mensagensRodando) return
  global._mensagensRodando = true
  try {
    const { data, error } = await createAdminClient().from('mensagens_agendadas').select('*').eq('ativo', true)
    if (error) {
      if (tabelaAusente(error)) return // MIGRATION_MENSAGENS.sql ainda não rodada
      throw error
    }
    for (const m of data as MensagemAgendada[]) {
      for (const s of slotsDevidos(m)) {
        // WhatsApp fora: tenta de novo no próximo minuto, até o fim da tolerância
        if (!getWaStatus().conectado && s.atrasoMin < TOLERANCIA_MIN) continue
        for (const g of m.grupos) {
          try {
            if (await enviarParaGrupo(m, g, s.slot) !== null) await esperar(3_000)
          } catch (e) {
            console.error(`[MENSAGENS] Erro em "${m.titulo}" → ${g.nome}:`, (e as Error).message)
          }
        }
      }
    }
  } finally {
    global._mensagensRodando = false
  }
}

/** Botão "Enviar agora". */
export async function enviarAgora(id: string): Promise<{ enviados: number; falhas: number }> {
  if (!getWaStatus().conectado) throw new Error('WhatsApp não conectado')
  const { data, error } = await createAdminClient().from('mensagens_agendadas').select('*').eq('id', id).single()
  if (error) throw error
  const m = data as MensagemAgendada
  const slot = `manual:${new Date().toISOString()}`
  let enviados = 0, falhas = 0
  for (const [i, g] of m.grupos.entries()) {
    if (i) await esperar(1_500)
    if (await enviarParaGrupo(m, g, slot)) enviados++; else falhas++
  }
  return { enviados, falhas }
}
