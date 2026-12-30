import { NextResponse } from 'next/server'
import { ehAdmin } from '@/lib/adminServer'
import { createAdminClient } from '@/lib/supabase/admin'
import { getWaStatus } from '@/lib/whatsapp'
import { tabelaAusente } from '@/lib/mensagens'
import { normalizarMensagem, type GrupoWa, type MensagemAgendada } from '@/lib/mensagensHorario'

const negado = () => NextResponse.json({ erro: 'Não autorizado' }, { status: 403 })

export async function GET() {
  if (!(await ehAdmin())) return negado()
  const db = createAdminClient()
  const [msgs, envios, grupos] = await Promise.all([
    db.from('mensagens_agendadas').select('*').order('created_at', { ascending: false }),
    db.from('mensagens_envios').select('id, mensagem_id, grupo, slot, status, detalhe, created_at')
      .order('created_at', { ascending: false }).limit(30),
    db.from('grupo_bolao').select('*').order('grupo'),
  ])
  if (grupos.error) return NextResponse.json({ erro: grupos.error.message }, { status: 500 })
  // Só grupos cadastrados em grupo_bolao (o JID do WhatsApp fica em whatsapp_jid ou id_telegram)
  const cadastrados: GrupoWa[] = grupos.data
    .map(g => ({ jid: String(g.whatsapp_jid || g.id_telegram || '').trim(), nome: String(g.grupo ?? '').trim() }))
    .filter(g => g.jid.endsWith('@g.us'))
  const error = msgs.error ?? envios.error
  if (error && !tabelaAusente(error)) return NextResponse.json({ erro: error.message }, { status: 500 })
  return NextResponse.json({
    tabelaExiste: !error, mensagens: msgs.data ?? [], envios: envios.data ?? [],
    grupos: cadastrados, conectado: getWaStatus().conectado,
  })
}

// Cria (sem id) ou altera (com id)
export async function POST(req: Request) {
  if (!(await ehAdmin())) return negado()
  const b = await req.json().catch(() => ({})) as Partial<MensagemAgendada>
  let dados
  try { dados = normalizarMensagem(b) }
  catch (e) { return NextResponse.json({ erro: (e as Error).message }, { status: 400 }) }

  const t = createAdminClient().from('mensagens_agendadas')
  const linha = { ...dados, updated_at: new Date().toISOString() }
  const { error } = b.id
    ? await t.update(linha).eq('id', b.id).select('id').single()
    : await t.insert(linha)
  if (error) {
    const erro = tabelaAusente(error) ? 'Rode o arquivo MIGRATION_MENSAGENS.sql no Supabase' : error.message
    return NextResponse.json({ erro }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}

export async function DELETE(req: Request) {
  if (!(await ehAdmin())) return negado()
  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ erro: 'id não informado' }, { status: 400 })
  const { error } = await createAdminClient().from('mensagens_agendadas').delete().eq('id', id)
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
