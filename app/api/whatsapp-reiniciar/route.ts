import { NextResponse } from 'next/server'
import { ehAdmin } from '@/lib/adminServer'
import { reiniciarWhatsApp } from '@/lib/whatsapp'

export async function POST() {
  if (!(await ehAdmin())) return NextResponse.json({ ok: false, erro: 'Não autorizado', error: 'Não autorizado' }, { status: 403 })
  try {
    await reiniciarWhatsApp()
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ ok: false, erro: (e as Error).message }, { status: 500 })
  }
}
