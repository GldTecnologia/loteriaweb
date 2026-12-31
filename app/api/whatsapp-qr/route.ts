import { NextResponse } from 'next/server'
import { ehAdmin } from '@/lib/adminServer'
import { getWaStatus, getQrDataUrl, iniciarWhatsApp } from '@/lib/whatsapp'

export async function GET() {
  if (!(await ehAdmin())) return NextResponse.json({ ok: false, erro: 'Não autorizado', error: 'Não autorizado' }, { status: 403 })
  await iniciarWhatsApp()
  const { conectado } = getWaStatus()
  if (conectado) return NextResponse.json({ conectado: true, qr: null })
  const qr = getQrDataUrl()
  return NextResponse.json({ conectado: false, qr: qr || null })
}
