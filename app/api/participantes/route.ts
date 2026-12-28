import { NextResponse } from 'next/server'
import { ehAdmin } from '@/lib/adminServer'
import { createAdminClient } from '@/lib/supabase/admin'
import { normalizarTelefone } from '@/lib/utils'

const negado = () => NextResponse.json({ erro: 'Não autorizado' }, { status: 403 })
const normGrupo = (g: unknown) => String(g || '').trim().toUpperCase()

// GET            → grupos (de jogos_mensal) com modalidades
// GET ?grupo=X   → participantes + cobranças mensais do grupo
export async function GET(req: Request) {
  if (!(await ehAdmin())) return negado()
  const db = createAdminClient()
  const grupo = new URL(req.url).searchParams.get('grupo')

  if (!grupo) {
    const { data, error } = await db.from('jogos_mensal').select('nome_grupo, modalidade, status')
    if (error) return NextResponse.json({ erro: error.message }, { status: 500 })
    const mapa = new Map<string, Set<string>>()
    for (const r of data || []) {
      const g = normGrupo(r.nome_grupo)
      if (!g) continue
      if (!mapa.has(g)) mapa.set(g, new Set())
      if (String(r.status).toUpperCase() === 'A') mapa.get(g)!.add(r.modalidade)
    }
    return NextResponse.json({
      grupos: [...mapa].map(([nome, mods]) => ({ nome, modalidades: [...mods] })).sort((a, b) => a.nome.localeCompare(b.nome)),
    })
  }

  const g = normGrupo(grupo)
  const [ps, cs] = await Promise.all([
    db.from('participantes_grupo').select('*').eq('nome_grupo', g).order('nome'),
    db.from('cobrancas').select('id, participante, participante_id, telefone, valor, status, modalidade, ciclo_inicio, ciclo_fim, mensagens_enviadas, ultima_cobranca_em, pago_em, created_at')
      .eq('origem', 'mensal').eq('nome_grupo', g).order('created_at', { ascending: false }).limit(300),
  ])
  if (ps.error) {
    const falta = /participantes_grupo|nome_grupo/.test(ps.error.message)
    return NextResponse.json({ erro: falta ? 'Rode o MIGRATION_MENSAL.sql no Supabase' : ps.error.message, migration: falta }, { status: falta ? 409 : 500 })
  }
  return NextResponse.json({ participantes: ps.data || [], cobrancas: cs.data || [] })
}

function validar(b: Record<string, unknown>) {
  const nome = String(b.nome || '').trim().toUpperCase()
  const telefone = normalizarTelefone(String(b.telefone || ''))
  const cotas = Number(b.cotas ?? 1)
  if (nome.split(/\s+/).filter(p => p.length >= 2).length < 1) return { erro: 'Informe o nome' }
  if (!telefone) return { erro: 'WhatsApp inválido (DDD + número)' }
  if (!(cotas > 0 && cotas <= 100)) return { erro: 'Cotas deve ser maior que 0' }
  return { nome, telefone, cotas }
}

export async function POST(req: Request) {
  if (!(await ehAdmin())) return negado()
  const b = await req.json()
  const v = validar(b)
  if ('erro' in v) return NextResponse.json(v, { status: 400 })
  const { data, error } = await createAdminClient().from('participantes_grupo')
    .insert({ nome_grupo: normGrupo(b.nome_grupo), ...v, ativo: true }).select('*').single()
  if (error) {
    const dup = /duplicate key|unique/i.test(error.message)
    return NextResponse.json({ erro: dup ? 'Esse WhatsApp já está cadastrado neste grupo' : error.message }, { status: dup ? 409 : 500 })
  }
  return NextResponse.json({ ok: true, participante: data })
}

export async function PUT(req: Request) {
  if (!(await ehAdmin())) return negado()
  const b = await req.json()
  if (!b.id) return NextResponse.json({ erro: 'id obrigatório' }, { status: 400 })
  const v = validar(b)
  if ('erro' in v) return NextResponse.json(v, { status: 400 })
  const { error } = await createAdminClient().from('participantes_grupo')
    .update({ ...v, ativo: b.ativo !== false }).eq('id', b.id)
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

export async function DELETE(req: Request) {
  if (!(await ehAdmin())) return negado()
  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ erro: 'id obrigatório' }, { status: 400 })
  const { error } = await createAdminClient().from('participantes_grupo').delete().eq('id', id)
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
