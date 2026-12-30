import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isAdminEmail } from '@/lib/auth'
import { statusAgendador, salvarConfig, rodarAgora, validarAgendamento, type ConfigAgendador, type Agendamento } from '@/lib/agendador'

async function exigirAdmin() {
  const { data: { user } } = await (await createClient()).auth.getUser()
  return isAdminEmail(user?.email)
}

export async function GET() {
  if (!(await exigirAdmin())) return NextResponse.json({ erro: 'Não autorizado' }, { status: 403 })
  return NextResponse.json(await statusAgendador())
}

export async function PUT(req: Request) {
  if (!(await exigirAdmin())) return NextResponse.json({ erro: 'Não autorizado' }, { status: 403 })
  const b = await req.json() as Partial<ConfigAgendador>
  if (!Array.isArray(b.agendamentos) || !b.agendamentos.length) {
    return NextResponse.json({ erro: 'Cadastre ao menos um agendamento' }, { status: 400 })
  }
  const agendamentos: Agendamento[] = b.agendamentos.map((a, i) => {
    const dias = String(a.dias_semana ?? '').split(',').map(n => parseInt(n, 10)).filter(n => n >= 0 && n <= 6)
    return {
      id: String(a.id || `ag${Date.now()}${i}`),
      nome: String(a.nome || '').trim().slice(0, 40) || `Agendamento ${i + 1}`,
      ativo: a.ativo !== false,
      dias_semana: [...new Set(dias)].sort().join(','),
      hora_inicio: String(a.hora_inicio ?? ''),
      hora_fim: String(a.hora_fim ?? ''),
      intervalo_min: Number(a.intervalo_min),
      repescagem_ate: String(a.repescagem_ate ?? ''),
      conferir_feriados: a.conferir_feriados === true,
    }
  })
  for (const a of agendamentos) {
    const erro = validarAgendamento(a)
    if (erro) return NextResponse.json({ erro }, { status: 400 })
  }
  const cfg: ConfigAgendador = { ativo: !!b.ativo, agendamentos }
  try {
    await salvarConfig(cfg)
    return NextResponse.json({ ok: true, config: cfg })
  } catch (e) {
    return NextResponse.json({ erro: (e as Error).message }, { status: 500 })
  }
}

// Executar agora (manual). referencia: 'hoje' | 'ontem' (conferir o sorteio de ontem)
export async function POST(req: Request) {
  if (!(await exigirAdmin())) return NextResponse.json({ erro: 'Não autorizado' }, { status: 403 })
  const { referencia } = await req.json().catch(() => ({ referencia: 'hoje' }))
  const ref = referencia === 'ontem' ? new Date(Date.now() - 24 * 3600 * 1000) : new Date()
  const r = await rodarAgora(`manual:${referencia === 'ontem' ? 'ontem' : 'hoje'}`, ref)
  if (!r.executou) return NextResponse.json({ ok: false, erro: 'Já existe uma conferência em andamento' }, { status: 409 })
  return NextResponse.json({ ok: true, resumo: r.resumo })
}
