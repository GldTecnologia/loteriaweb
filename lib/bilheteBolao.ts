// lib/bilheteBolao.ts — monta e envia o bilhete (comprovante) de um lote do bolão
import { createAdminClient } from './supabase/admin'
import { gerarImagemBilhete } from './gerarBilhete'
import { enviarImagemBuffer, resolverJid } from './whatsapp'
import { apostaToNumeros, formatDate, valorLote } from './utils'

const dataHoraSP = (iso: string) => new Date(iso).toLocaleString('pt-BR', {
  timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
}).replace(',', '')

/** Imagem PNG do bilhete do lote (codigo_autenticacao). null se o lote não existe. */
export async function imagemBilheteDoLote(codigo: string): Promise<{ png: Buffer; telefone: string | null; pago: boolean } | null> {
  const db = createAdminClient()
  const { data: jogos } = await db.from('jogos').select('*, bolao:boloes(*)')
    .eq('codigo_autenticacao', codigo).order('sequencia', { ascending: true })
  if (!jogos?.length) return null

  const j0 = jogos[0]
  const bolao = j0.bolao || {}
  const participantes = new Set(jogos.map(j => String(j.participante).trim().toUpperCase()))
  const pago = jogos.every(j => j.status_pagamento === 'pago')

  const png = await gerarImagemBilhete({
    modalidade: j0.modalidade || bolao.modalidade || '',
    concurso: bolao.concurso ?? '—',
    dataSorteio: bolao.data_sorteio ? formatDate(bolao.data_sorteio) : '—',
    horaSorteio: bolao.hora_sorteio ? String(bolao.hora_sorteio).slice(0, 5) : null,
    participante: [...participantes].join(', '),
    registradoEm: dataHoraSP(j0.data || j0.created_at || new Date().toISOString()),
    jogos: jogos.map((j, i) => ({ seq: Number(j.sequencia) || i + 1, numeros: apostaToNumeros(j.aposta) })),
    valor: valorLote(Number(bolao.valor_cota || 0), participantes.size),
    pago,
    codigo,
    nomeBolao: bolao.descricao || undefined,
  })
  return { png, telefone: j0.telefone ?? null, pago }
}

// Evita mandar o mesmo bilhete pago duas vezes (ex.: baixa manual jogo a jogo)
const g = globalThis as unknown as { _bilhetesEnviados?: Set<string> }
const enviados = (g._bilhetesEnviados ??= new Set<string>())

/** Envia o bilhete PAGO no WhatsApp de quem registrou o lote. */
export async function enviarBilhetePago(codigo: string, jidPreferido?: string | null): Promise<boolean> {
  if (enviados.has(codigo)) return false
  const r = await imagemBilheteDoLote(codigo)
  if (!r || !r.pago) return false
  const jid = jidPreferido || (r.telefone ? await resolverJid(r.telefone) : null)
  if (!jid) return false
  enviados.add(codigo)
  await enviarImagemBuffer(jid, r.png, '🎟️ Seu comprovante do bolão — pagamento confirmado. Boa sorte! 🍀')
  console.log(`[BILHETE] 🎟️ Comprovante do lote ${codigo} enviado para ${jid}`)
  return true
}
