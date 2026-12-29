// lib/roboPagamento.ts — robô que cobra pelo WhatsApp, lê o comprovante e dá baixa
// Fluxo completo: ROBO_PAGAMENTO.md §6.1

import os from 'os'
import path from 'path'
import { mkdir, writeFile } from 'fs/promises'
import { downloadMediaMessage, normalizeMessageContent, type WAMessage } from '@whiskeysockets/baileys'
import pino from 'pino'
import { createAdminClient } from './supabase/admin'
import { enviarMensagem, getSock, resolverJid } from './whatsapp'
import { lerTextoComprovante, extrairDados, casarTxid, confereRecebedor } from './lerComprovante'
import { Pix } from './pix'
import { txidDoCodigo, valorLote, formatBRL } from './utils'

interface Cobranca {
  id: string
  origem: 'bolao' | 'mensal'
  nome_grupo?: string | null
  modalidade?: string | null
  codigo_autenticacao: string | null
  bolao_id: number | null
  participante: string
  telefone: string
  wa_jid: string | null
  valor: number
  txid: string
  status: 'pendente' | 'aguardando_revisao' | 'pago' | 'cancelado'
  created_at: string
}

const logger = pino({ level: 'silent' })
const PASTA_COMPROVANTES = process.env.COMPROVANTES_PATH || path.join(os.homedir(), '.wa-loteria-comprovantes')
const ADMIN_JID = process.env.WHATSAPP_ADMIN_JID || '' // opcional: avisa o organizador quando cair em revisão

async function buscarChavePix() {
  const { data } = await createAdminClient()
    .from('chave_pix').select('chave, nome, cidade').order('id', { ascending: false }).limit(1)
  return data?.[0] ?? null
}

function dataSP(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso)) // YYYY-MM-DD
}

/** Mesmo número? Compara DDD + 8 últimos dígitos (ignora 9º dígito e DDI). */
function mesmoTelefone(a: string, b: string): boolean {
  const n = (x: string) => {
    const d = x.replace(/\D/g, '').replace(/^55/, '')
    return d.length >= 10 ? d.slice(0, 2) + d.slice(-8) : d
  }
  return !!a && !!b && n(a) === n(b)
}

// ═════════════════════════════════════════════════════════════════════════════
//  1. Criar cobrança do lote e mandar a primeira mensagem
// ═════════════════════════════════════════════════════════════════════════════

export async function criarCobrancaBolao(codigoAutenticacao: string) {
  const db = createAdminClient()

  const { data: existente } = await db
    .from('cobrancas').select('*').eq('codigo_autenticacao', codigoAutenticacao).maybeSingle()
  if (existente) return { cobranca: existente as Cobranca, nova: false, enviada: false }

  const { data: jogos, error } = await db
    .from('jogos')
    .select('participante, telefone, bolao_id, bolao:boloes(modalidade, concurso, data_sorteio, valor_cota)')
    .eq('codigo_autenticacao', codigoAutenticacao)
  if (error) throw error
  if (!jogos?.length) throw new Error('Lote não encontrado')

  const telefone = jogos.find(j => j.telefone)?.telefone
  if (!telefone) throw new Error('Lote sem telefone informado')

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const bolao = (Array.isArray(jogos[0].bolao) ? jogos[0].bolao[0] : jogos[0].bolao) as any
  if (!bolao) throw new Error('Bolão do lote não encontrado')

  const participantes = [...new Set(jogos.map(j => j.participante.trim().toUpperCase()))]
  const valor = valorLote(bolao.valor_cota, participantes.length)
  const txid = txidDoCodigo(codigoAutenticacao)
  const waJid = await resolverJid(telefone)

  const { data: cobranca, error: errIns } = await db.from('cobrancas').insert({
    origem: 'bolao',
    codigo_autenticacao: codigoAutenticacao,
    bolao_id: jogos[0].bolao_id,
    participante: participantes.join(', '),
    telefone,
    wa_jid: waJid,
    valor,
    txid,
  }).select('*').single()
  if (errIns) throw errIns

  if (!waJid) {
    console.warn(`[ROBO] ${telefone} não tem WhatsApp — cobrança ${cobranca.id} sem mensagem`)
    return { cobranca: cobranca as Cobranca, nova: true, enviada: false }
  }

  // PIX Copia e Cola idêntico ao QR do site (mesmo txid/valor/descrição)
  let copiaECola = ''
  const chave = await buscarChavePix()
  if (chave) {
    copiaECola = new Pix(chave.chave, `Auth:${txid.slice(0, 16)}`, chave.nome ?? '', chave.cidade ?? '', txid, valor).getPayload()
  }

  const primeiroNome = participantes[0].split(' ')[0]
  const sorteio = bolao.data_sorteio ? new Date(bolao.data_sorteio + 'T12:00:00').toLocaleDateString('pt-BR') : ''
  await enviarMensagem(waJid, [
    `🍀 Olá, *${primeiroNome}*! Recebemos ${jogos.length} jogo${jogos.length > 1 ? 's' : ''} no bolão *${bolao.modalidade} #${bolao.concurso}*${sorteio ? ` (sorteio ${sorteio})` : ''}.`,
    ``,
    `💳 Valor: *${formatBRL(valor)}*`,
    ``,
    `Pague pelo QR Code do site ou pelo PIX Copia e Cola abaixo e depois *envie o comprovante aqui* (print/foto ou PDF).`,
    `Eu confiro e confirmo automaticamente ✅`,
  ].join('\n'))
  if (copiaECola) await enviarMensagem(waJid, copiaECola)

  await db.from('cobrancas').update({
    mensagens_enviadas: 1, ultima_cobranca_em: new Date().toISOString(),
  }).eq('id', cobranca.id)

  return { cobranca: cobranca as Cobranca, nova: true, enviada: true }
}

// ═════════════════════════════════════════════════════════════════════════════
//  2. Mensagem recebida → se for comprovante, lê e dá baixa
// ═════════════════════════════════════════════════════════════════════════════

function extrairMidia(msg: WAMessage): { mimetype: string; ext: string } | null {
  const c = normalizeMessageContent(msg.message)
  if (!c) return null
  if (c.imageMessage) return { mimetype: c.imageMessage.mimetype || 'image/jpeg', ext: 'jpg' }
  const doc = c.documentMessage || c.documentWithCaptionMessage?.message?.documentMessage
  if (doc) {
    const mt = doc.mimetype || ''
    if (mt.includes('pdf')) return { mimetype: mt, ext: 'pdf' }
    if (mt.startsWith('image/')) return { mimetype: mt, ext: mt.split('/')[1] || 'jpg' }
  }
  return null
}

export async function processarMensagemRecebida(msg: WAMessage) {
  const jid = msg.key.remoteJid || ''
  if (msg.key.fromMe || !jid) return
  if (jid.endsWith('@g.us') || jid.endsWith('@broadcast') || jid.endsWith('@newsletter')) return

  const midia = extrairMidia(msg)
  if (!midia) return // texto, áudio, figurinha… o robô não responde

  const db = createAdminClient()
  const telefoneAlt = msg.key.remoteJidAlt || '' // quando remoteJid vem como @lid, aqui costuma vir o número

  const { data: pendentesRaw } = await db
    .from('cobrancas').select('*').in('status', ['pendente', 'aguardando_revisao']).limit(5000)
  const pendentes = (pendentesRaw || []) as Cobranca[]

  const doRemetente = pendentes.filter(c =>
    c.wa_jid === jid ||
    mesmoTelefone(c.telefone, jid.split('@')[0]) ||
    (telefoneAlt && mesmoTelefone(c.telefone, telefoneAlt.split('@')[0])))

  // Lê o arquivo
  const sock = getSock()
  const buf = await downloadMediaMessage(msg, 'buffer', {}, {
    logger,
    reuploadRequest: sock ? sock.updateMediaMessage : (m => Promise.resolve(m)),
  }) as Buffer

  await mkdir(PASTA_COMPROVANTES, { recursive: true })
  const arquivo = path.join(PASTA_COMPROVANTES, `${Date.now()}-${jid.split('@')[0]}.${midia.ext}`)
  await writeFile(arquivo, buf)

  const t0 = Date.now()
  const texto = await lerTextoComprovante(buf, midia.mimetype)
  const dados = extrairDados(texto)
  console.log(`[ROBO] 🧾 Comprovante de ${jid} lido em ${Date.now() - t0}ms →`,
    JSON.stringify({ valor: dados.valor, data: dados.data, e2e: dados.e2e }))

  // Casa pelo código do QR (txid) — independe de quem mandou
  const match = casarTxid(dados.candidatosTxid, pendentes.map(c => c.txid))
  let cobranca: Cobranca | undefined = match ? pendentes.find(c => c.txid === match.txid) : undefined

  // Sem txid legível: tenta pelas cobranças do remetente (nunca aprova sozinho nesse caso)
  if (!cobranca && doRemetente.length) {
    cobranca = doRemetente.find(c => dados.valor != null && Math.abs(c.valor - dados.valor) < 0.01) ?? doRemetente[0]
  }

  // Comprovante de algo que já foi pago?
  if (!cobranca && match === null) {
    const { data: pagas } = await db.from('cobrancas').select('txid').eq('status', 'pago')
      .order('pago_em', { ascending: false }).limit(2000)
    const jaPago = casarTxid(dados.candidatosTxid, (pagas || []).map(p => p.txid))
    if (jaPago) {
      await registrar(db, { jid, arquivo, midia, texto, dados, cobrancaId: null, resultado: 'rejeitado', motivo: 'cobrança já paga' })
      await enviarMensagem(jid, '✅ Esse pagamento já estava confirmado. Está tudo certo!')
      return
    }
  }

  if (!cobranca) {
    if (!dados.ehPix) return // imagem qualquer de alguém sem cobrança: ignora
    await registrar(db, { jid, arquivo, midia, texto, dados, cobrancaId: null, resultado: 'revisao', motivo: 'nenhuma cobrança encontrada' })
    await enviarMensagem(jid, '📥 Recebi seu comprovante, mas não encontrei um pagamento pendente para ele. O organizador vai conferir manualmente.')
    await avisarAdmin(`⚠️ Comprovante sem cobrança encontrada\nDe: ${jid}\nValor lido: ${dados.valor != null ? formatBRL(dados.valor) : '?'}\nArquivo: ${arquivo}`)
    return
  }

  // ── Validações (ROBO_PAGAMENTO.md §4.2)
  const problemas: string[] = []
  if (!dados.ehPix) problemas.push('não parece um comprovante PIX')
  // Mensal pago pelo QR do GRUPO (sem txid individual): aceita se o remetente tem
  // exatamente UMA cobrança mensal pendente com esse valor e o comprovante tem E2E.
  const mensalPorTelefone = !match && cobranca.origem === 'mensal' && !!dados.e2e && dados.valor != null &&
    doRemetente.filter(c => c.origem === 'mensal' && Math.abs(Number(c.valor) - dados.valor!) < 0.01).length === 1
  if (!match && !mensalPorTelefone) problemas.push('código do pagamento não encontrado no comprovante')
  if (dados.valor == null) problemas.push('não consegui ler o valor')
  else if (Math.abs(dados.valor - Number(cobranca.valor)) >= 0.01)
    problemas.push(`valor lido ${formatBRL(dados.valor)}, esperado ${formatBRL(Number(cobranca.valor))}`)
  const chave = await buscarChavePix()
  if (!confereRecebedor(texto, chave?.nome)) problemas.push('recebedor diferente do titular da chave PIX')
  if (dados.data && dados.data < dataSP(cobranca.created_at)) problemas.push('data do pagamento anterior ao registro dos jogos')
  if (dados.e2e) {
    const { data: usado } = await db.from('comprovantes').select('id')
      .eq('id_transacao', dados.e2e).eq('resultado', 'aprovado').limit(1)
    if (usado?.length) problemas.push('esse comprovante já foi usado em outro pagamento')
  }

  // Atualiza o JID da cobrança (útil quando o WhatsApp usa @lid)
  if (!cobranca.wa_jid) await db.from('cobrancas').update({ wa_jid: jid }).eq('id', cobranca.id)

  if (problemas.length === 0) {
    const reg = await registrar(db, { jid, arquivo, midia, texto, dados, cobrancaId: cobranca.id, resultado: 'aprovado', motivo: null })
    if (!reg.ok) { // índice único do E2E pegou corrida/reuso
      problemas.push('esse comprovante já foi usado em outro pagamento')
    } else {
      await darBaixa(cobranca)
      await enviarMensagem(jid, cobranca.origem === 'mensal'
        ? [
            `✅ *Pagamento confirmado!*`,
            ``,
            `${formatBRL(Number(cobranca.valor))} recebido — ${cobranca.participante}.`,
            `Bolão ${cobranca.modalidade ?? ''} · ${cobranca.nome_grupo ?? ''} renovado. Boa sorte! 🍀`,
          ].join('\n')
        : [
            `✅ *Pagamento confirmado!*`,
            ``,
            `${formatBRL(Number(cobranca.valor))} recebido — ${cobranca.participante}.`,
            `Seus jogos estão garantidos. Boa sorte! 🍀`,
          ].join('\n'))
      console.log(`[ROBO] ✅ Baixa automática — cobrança ${cobranca.id} (${cobranca.participante})`)
      if (cobranca.codigo_autenticacao) {
        const { enviarBilhetePago } = await import('./bilheteBolao')
        await enviarBilhetePago(cobranca.codigo_autenticacao, jid)
          .catch(e => console.error('[BILHETE] Falha ao enviar:', (e as Error).message))
      }
      return
    }
  }

  // ── Revisão manual
  await registrar(db, { jid, arquivo, midia, texto, dados, cobrancaId: cobranca.id, resultado: 'revisao', motivo: problemas.join('; ') })
  await db.from('cobrancas').update({ status: 'aguardando_revisao' }).eq('id', cobranca.id)
  await enviarMensagem(jid, [
    `📥 Recebi seu comprovante, mas preciso que o organizador confira:`,
    ...problemas.map(p => `• ${p}`),
    ``,
    `Se mandou o arquivo errado, pode enviar o comprovante correto aqui.`,
  ].join('\n'))
  await avisarAdmin(`⚠️ Comprovante para revisão — ${cobranca.participante}\n${problemas.map(p => `• ${p}`).join('\n')}\nArquivo: ${arquivo}`)
}

/** Marca a cobrança e todos os jogos do lote como pagos. */
export async function darBaixa(cobranca: Pick<Cobranca, 'id' | 'codigo_autenticacao'>) {
  const db = createAdminClient()
  await db.from('cobrancas').update({ status: 'pago', pago_em: new Date().toISOString() }).eq('id', cobranca.id)
  if (cobranca.codigo_autenticacao) {
    await db.from('jogos').update({ status_pagamento: 'pago' }).eq('codigo_autenticacao', cobranca.codigo_autenticacao)
  }
}

async function registrar(
  db: ReturnType<typeof createAdminClient>,
  r: {
    jid: string; arquivo: string; midia: { mimetype: string }; texto: string
    dados: ReturnType<typeof extrairDados>; cobrancaId: string | null
    resultado: 'aprovado' | 'revisao' | 'rejeitado'; motivo: string | null
  },
): Promise<{ ok: boolean }> {
  const { error } = await db.from('comprovantes').insert({
    cobranca_id: r.cobrancaId,
    wa_jid: r.jid,
    tipo_arquivo: r.midia.mimetype,
    arquivo_path: r.arquivo,
    texto_ocr: r.texto,
    dados_extraidos: r.dados,
    id_transacao: r.dados.e2e,
    valor_lido: r.dados.valor,
    resultado: r.resultado,
    motivo: r.motivo,
  })
  if (error) console.error('[ROBO] Erro ao registrar comprovante:', error.message)
  return { ok: !error }
}

async function avisarAdmin(texto: string) {
  if (ADMIN_JID) await enviarMensagem(ADMIN_JID, texto)
}
