// lib/acessoWhatsapp.ts — código de acesso de 6 dígitos enviado pelo WhatsApp
import { createHash, randomInt } from 'crypto'
import { createAdminClient } from './supabase/admin'
import { iniciarWhatsApp, resolverJid, enviarMensagemConfirmada } from './whatsapp'
import { apostasAbertas, prazoApostas, formatarPrazo } from './utils'

export const CODIGO = { validadeMin: 10, maxPorHora: 3, maxTentativas: 5 }

const hashCodigo = (tel: string, codigo: string) =>
  createHash('sha256').update(`${tel}:${codigo}:${process.env.ACESSO_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY}`).digest('hex')

export function mascararTelefone(tel: string): string {
  const d = tel.replace(/^55/, '')
  return `(${d.slice(0, 2)}) ${d.length === 11 ? d.slice(2, 3) + '****' : '****'}-${d.slice(-4)}`
}

export class ErroAcesso extends Error {
  constructor(msg: string, public status = 400) { super(msg) }
}

/** Bolão aberto com apostas ainda permitidas (o mais recente). */
export async function bolaoComApostasAbertas() {
  const { data, error } = await createAdminClient().from('boloes').select('*')
    .eq('status', 'aberto').order('created_at', { ascending: false })
  if (error) throw error
  const abertos = data || []
  const valido = abertos.find(b => apostasAbertas(b))
  return { bolao: valido ?? null, ultimoAberto: abertos[0] ?? null }
}

export async function solicitarCodigo(tel: string, opts: { forcarNovo?: boolean } = {}) {
  const db = createAdminClient()
  const { bolao, ultimoAberto } = await bolaoComApostasAbertas()
  if (!bolao) {
    if (ultimoAberto) {
      const p = prazoApostas(ultimoAberto)
      throw new ErroAcesso(`Apostas encerradas para o concurso ${ultimoAberto.concurso}${p ? ` (prazo: ${formatarPrazo(p)})` : ''}.`, 403)
    }
    throw new ErroAcesso('Nenhum bolão aberto para apostas no momento.', 403)
  }

  // Já tem código válido (não usado, no prazo, com tentativas)? Não gera outro: pede para digitar o mesmo.
  const { data: vigentes } = await db.from('codigos_acesso').select('id, created_at, expira_em, tentativas')
    .eq('telefone', tel).is('usado_em', null).gt('expira_em', new Date().toISOString())
    .order('created_at', { ascending: false }).limit(1)
  const vigente = vigentes?.[0]
  if (vigente && vigente.tentativas < CODIGO.maxTentativas) {
    if (!opts.forcarNovo) {
      return { mascara: mascararTelefone(tel), validadeMin: CODIGO.validadeMin, reaproveitado: true,
        enviadoEm: vigente.created_at as string, expiraEm: vigente.expira_em as string }
    }
    // "Reenviar código": invalida o anterior antes de gerar outro
    await db.from('codigos_acesso').update({ expira_em: new Date().toISOString() }).eq('id', vigente.id)
  }

  const umaHora = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const { count } = await db.from('codigos_acesso').select('id', { count: 'exact', head: true })
    .eq('telefone', tel).gte('created_at', umaHora)
  if ((count ?? 0) >= CODIGO.maxPorHora) throw new ErroAcesso('Muitos códigos pedidos para esse número. Tente de novo em alguns minutos.', 429)

  await iniciarWhatsApp()
  const jid = await resolverJid(tel)
  if (!jid) throw new ErroAcesso('Esse número não tem WhatsApp. Confira o DDD e o número.')

  const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0')
  const expira = new Date(Date.now() + CODIGO.validadeMin * 60 * 1000)
  const { error } = await db.from('codigos_acesso').insert({
    telefone: tel, codigo_hash: hashCodigo(tel, codigo), bolao_id: bolao.id, expira_em: expira.toISOString(),
  })
  if (error) throw error

  const prazo = prazoApostas(bolao)
  const ok = await enviarMensagemConfirmada(jid, [
    `🔐 Seu código de acesso ao bolão: *${codigo}*`,
    ``,
    `Vale por ${CODIGO.validadeMin} minutos. Não compartilhe com ninguém.`,
    `🎯 ${bolao.modalidade} · Concurso ${bolao.concurso}${prazo ? ` — apostas até ${formatarPrazo(prazo)}` : ''}`,
  ].join('\n'))
  if (!ok) throw new ErroAcesso('Não consegui enviar o WhatsApp agora. Tente de novo em instantes.', 503)

  console.log(`[ACESSO] 🔐 Código enviado para ${mascararTelefone(tel)}`)
  return { mascara: mascararTelefone(tel), validadeMin: CODIGO.validadeMin, reaproveitado: false,
    enviadoEm: new Date().toISOString(), expiraEm: expira.toISOString() }
}

/** Confere o código. Devolve até quando o acesso vale (prazo das apostas). */
export async function verificarCodigo(tel: string, codigo: string) {
  const db = createAdminClient()
  const { data: rows } = await db.from('codigos_acesso').select('*')
    .eq('telefone', tel).is('usado_em', null).gt('expira_em', new Date().toISOString())
    .order('created_at', { ascending: false }).limit(1)
  const c = rows?.[0]
  if (!c) throw new ErroAcesso('Código expirado. Peça um novo.')
  if (c.tentativas >= CODIGO.maxTentativas) throw new ErroAcesso('Muitas tentativas erradas. Peça um novo código.', 429)

  if (c.codigo_hash !== hashCodigo(tel, codigo)) {
    await db.from('codigos_acesso').update({ tentativas: c.tentativas + 1 }).eq('id', c.id)
    const restam = CODIGO.maxTentativas - c.tentativas - 1
    throw new ErroAcesso(restam > 0 ? `Código incorreto. Você ainda tem ${restam} tentativa${restam > 1 ? 's' : ''}.` : 'Código incorreto. Peça um novo código.')
  }
  await db.from('codigos_acesso').update({ usado_em: new Date().toISOString() }).eq('id', c.id)

  const { bolao } = await bolaoComApostasAbertas()
  if (!bolao) throw new ErroAcesso('As apostas deste bolão acabaram de encerrar.', 403)
  const prazo = prazoApostas(bolao)
  // Sem prazo definido: 12 horas de acesso
  const exp = prazo ? prazo.getTime() : Date.now() + 12 * 60 * 60 * 1000
  return { bolaoId: bolao.id as number, exp }
}
