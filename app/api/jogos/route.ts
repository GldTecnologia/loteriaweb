import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { randomUUID } from 'crypto'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { emFila } from '@/lib/filaBolao'
import { lerAcesso, COOKIE_ACESSO } from '@/lib/acessoSessao'
import { apostasAbertas, normalizarTelefone, numerosToAposta, validarNome } from '@/lib/utils'
import { validarChavePixAuto } from '@/lib/validarPix'
import { responderErro } from '@/lib/erroApi'
import { CAMPOS_JOGO, paraTela, type LinhaJogo } from '@/lib/jogosLeitura'
import { exigirSessao } from '@/lib/sessaoServer'
import { MODALIDADE_CONFIG, type Bolao, type Modalidade } from '@/types'

class ErroJogos extends Error {
  constructor(msg: string, public status = 400) { super(msg) }
}

const MAX_LOTE = 500

interface Item { participante: string; sequencia: string; chavePix: string; aposta: string }

/** Confere o que não depende do banco: nome, PIX, sequência e dezenas de cada jogo. */
function lerItem(bruto: unknown, max: number, dezenas: number): Item {
  const j = (bruto ?? {}) as Record<string, unknown>
  const participante = typeof j.participante === 'string' ? j.participante.trim().toUpperCase() : ''
  const nome = validarNome(participante)
  if (participante.length > 200 || !nome.valido) throw new ErroJogos(nome.erro ?? 'Informe o participante')

  const pix = typeof j.chavePix === 'string' ? j.chavePix.trim() : ''
  if (!pix) throw new ErroJogos('Informe a chave PIX do participante')
  const pixValidado = validarChavePixAuto(pix)
  if (!pixValidado.valido) throw new ErroJogos(pixValidado.erro ?? 'Chave PIX inválida')

  if (typeof j.sequencia !== 'string' || !/^\d{3,6}$/.test(j.sequencia)) throw new ErroJogos('Sequência inválida')

  const nums = Array.isArray(j.numeros) ? j.numeros as unknown[] : []
  const validos = nums.every(n => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= max)
  if (nums.length !== dezenas || !validos || new Set(nums).size !== dezenas) {
    throw new ErroJogos(`Cada jogo precisa ter exatamente ${dezenas} dezenas diferentes, de 01 a ${max}`)
  }
  return { participante, sequencia: j.sequencia, chavePix: pixValidado.formatado ?? pix, aposta: numerosToAposta(nums as number[]) }
}

async function gravar(bolaoId: number, jogos: unknown[], telefone: string, userId: string | null) {
  const db = createAdminClient()
  const { data: bolao, error: erroBolao } = await db.from('boloes').select('*').eq('id', bolaoId).maybeSingle<Bolao>()
  if (erroBolao) throw erroBolao
  if (!bolao) throw new ErroJogos('Bolão não encontrado', 404)
  if (!apostasAbertas(bolao)) throw new ErroJogos('As apostas deste bolão já estão encerradas.', 403)

  const config = MODALIDADE_CONFIG[bolao.modalidade as Modalidade]
  if (!config) throw new ErroJogos('Modalidade não reconhecida')
  const dezenas = bolao.qtd_numeros ?? config.minQtd
  const itens = jogos.map(j => lerItem(j, config.max, dezenas))

  if (new Set(itens.map(i => i.aposta)).size !== itens.length) throw new ErroJogos('Há jogos repetidos na lista', 409)
  if (new Set(itens.map(i => `${i.participante}|${i.sequencia}`)).size !== itens.length) throw new ErroJogos('Sequência repetida na lista')

  // Cada participante precisa fechar exatamente a quantidade de jogos do bolão
  const limite = bolao.qtd_jogos ?? 99
  const nomes = [...new Set(itens.map(i => i.participante))]
  const faltando: string[] = []
  for (const nome of nomes) {
    const { count, error } = await db.from('jogos').select('id', { count: 'exact', head: true })
      .eq('bolao_id', bolaoId).eq('participante', nome)
    if (error) throw error
    const total = (count ?? 0) + itens.filter(i => i.participante === nome).length
    if (total > limite) throw new ErroJogos(`${nome} já atingiu o limite de ${limite} jogo${limite > 1 ? 's' : ''} neste bolão`, 409)
    if (total < limite) faltando.push(`${nome} (${total}/${limite})`)
  }
  if (faltando.length) throw new ErroJogos(`Jogo(s) incompletos — faltam jogos: ${faltando.join(' · ')}`)

  const { data: repetidos, error: erroRepetidos } = await db.from('jogos').select('participante, aposta')
    .eq('bolao_id', bolaoId).in('aposta', itens.map(i => i.aposta))
  if (erroRepetidos) throw erroRepetidos
  if (repetidos.length) {
    throw new ErroJogos(`Jogo(s) já registrado(s) por outro usuário: ${repetidos.map(d => `[${d.aposta}] → ${d.participante}`).join(' · ')}`, 409)
  }

  const codigo = randomUUID()
  const data = new Date().toISOString()
  const { data: inseridos, error } = await db.from('jogos').insert(itens.map(i => ({
    bolao_id: bolaoId,
    modalidade: bolao.modalidade,
    user_id: userId,
    participante: i.participante,
    sequencia: i.sequencia,
    aposta: i.aposta,
    quantidade: dezenas,
    chave_pix: i.chavePix,
    telefone,
    codigo_autenticacao: codigo,
    status_pagamento: 'pendente',
    data,
  }))).select('id')
  if (error) throw error
  return { id: inseridos[0].id as number, codigo_autenticacao: codigo, quantidade: itens.length }
}

/**
 * Relatórios: os 200 jogos mais recentes; o participante do WhatsApp recebe só os registrados com o número dele.
 * ?todos=1 (administrador): lista completa por participante, com &bolao= opcional, para o Ag. Conferência.
 */
export async function GET(req: Request) {
  try {
    const s = await exigirSessao()
    const q = new URL(req.url).searchParams
    if (s.tipo === 'participante' && !s.telefone) return NextResponse.json({ ok: true, jogos: [] })

    let consulta = createAdminClient().from('jogos').select(CAMPOS_JOGO)
    if (s.tipo === 'participante') consulta = consulta.eq('telefone', s.telefone!)
    if (s.admin && q.get('todos')) {
      if (q.get('bolao')) consulta = consulta.eq('bolao_id', Number(q.get('bolao')) || 0)
      consulta = consulta.order('participante')
    } else {
      consulta = consulta.order('data', { ascending: false }).limit(200)
    }
    const { data, error } = await consulta.returns<LinhaJogo[]>()
    if (error) throw error
    return NextResponse.json({ ok: true, jogos: data.map(j => paraTela(j, s)) })
  } catch (err) { return responderErro('api/jogos', err) }
}

/** Registra o lote de jogos. Prazo, limite e duplicidade são conferidos aqui, com o relógio e os dados do servidor. */
export async function POST(req: Request) {
  try {
    const { data: { user } } = await (await createClient()).auth.getUser()
    const acesso = user ? null : await lerAcesso((await cookies()).get(COOKIE_ACESSO)?.value)
    if (!user && !acesso) throw new ErroJogos('Sua sessão expirou. Entre novamente.', 401)

    const corpo = await req.json().catch(() => null)
    const bolaoId = Number(corpo?.bolao_id)
    if (!Number.isInteger(bolaoId) || bolaoId <= 0) throw new ErroJogos('Bolão inválido')
    if (!Array.isArray(corpo.jogos) || corpo.jogos.length === 0) throw new ErroJogos('Nenhum jogo para confirmar')
    if (corpo.jogos.length > MAX_LOTE) throw new ErroJogos('Jogos demais em um único envio')

    // Quem entrou pelo WhatsApp registra sempre com o número confirmado no login
    const telefone = acesso?.tel ?? normalizarTelefone(String(corpo.telefone ?? ''))
    if (!telefone) throw new ErroJogos('Informe o WhatsApp com DDD (ex: 11999999999)')

    const r = await emFila(bolaoId, () => gravar(bolaoId, corpo.jogos, telefone, user?.id ?? null))
    return NextResponse.json({ ok: true, ...r }, { status: 201 })
  } catch (err) {
    if (err instanceof ErroJogos) return NextResponse.json({ ok: false, erro: err.message }, { status: err.status })
    console.error('[api/jogos]', (err as Error).message)
    return NextResponse.json({ ok: false, erro: 'Não foi possível registrar os jogos. Tente novamente.' }, { status: 500 })
  }
}
