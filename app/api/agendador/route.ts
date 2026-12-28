import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isAdminEmail } from '@/lib/auth'
import { statusAgendador, salvarConfig, rodarAgora, horaValida, type ConfigAgendador } from '@/lib/agendador'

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
  const dias = String(b.dias_semana ?? '').split(',').map(n => parseInt(n, 10)).filter(n => n >= 0 && n <= 6)
  const cfg: ConfigAgendador = {
    ativo: !!b.ativo,
    dias_semana: [...new Set(dias)].sort().join(','),
    hora_inicio: String(b.hora_inicio ?? ''),
    hora_fim: String(b.hora_fim ?? ''),
    intervalo_min: Number(b.intervalo_min),
    repescagem_ate: String(b.repescagem_ate ?? ''),
  }
  if (!horaValida(cfg.hora_inicio) || !horaValida(cfg.hora_fim)) return NextResponse.json({ erro: 'Horário inválido (use HH:MM)' }, { status: 400 })
  if (cfg.hora_inicio > cfg.hora_fim) return NextResponse.json({ erro: 'Início deve ser antes do fim (a janela não atravessa a meia-noite; use a repescagem)' }, { status: 400 })
  if (cfg.repescagem_ate && !horaValida(cfg.repescagem_ate)) return NextResponse.json({ erro: 'Horário da repescagem inválido' }, { status: 400 })
  if (cfg.repescagem_ate && cfg.repescagem_ate >= cfg.hora_inicio) return NextResponse.json({ erro: 'Repescagem deve terminar antes do início da janela' }, { status: 400 })
  if (!Number.isInteger(cfg.intervalo_min) || cfg.intervalo_min < 1 || cfg.intervalo_min > 180) return NextResponse.json({ erro: 'Intervalo deve ser de 1 a 180 minutos' }, { status: 400 })
  if (!dias.length) return NextResponse.json({ erro: 'Escolha ao menos um dia' }, { status: 400 })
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
