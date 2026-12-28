import { NextResponse } from 'next/server'
import { rodarAgora } from '@/lib/agendador'

// Mantida por compatibilidade (cron antigo / chamada manual). Usa a mesma trava do agendador interno.
export async function GET() {
  try {
    const r = await rodarAgora('api/executar')
    if (!r.executou) return NextResponse.json({ status: '⏳ Conferência já em andamento.' }, { status: 409 })
    return NextResponse.json({ status: '✅ Conferência executada com sucesso.', resumo: r.resumo })
  } catch (err) {
    console.error('[executar]', err)
    return NextResponse.json({ error: '❌ Erro na execução.', detalhe: (err as Error).message }, { status: 500 })
  }
}
