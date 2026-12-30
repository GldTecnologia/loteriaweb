import { NextResponse } from 'next/server'
import { ehAdmin } from '@/lib/adminServer'
import { enviarAgora } from '@/lib/mensagens'

export async function POST(req: Request) {
  if (!(await ehAdmin())) return NextResponse.json({ erro: 'Não autorizado' }, { status: 403 })
  const { id } = await req.json().catch(() => ({}))
  if (!id) return NextResponse.json({ erro: 'id não informado' }, { status: 400 })
  try {
    return NextResponse.json({ ok: true, ...(await enviarAgora(String(id))) })
  } catch (e) {
    return NextResponse.json({ erro: (e as Error).message }, { status: 500 })
  }
}
