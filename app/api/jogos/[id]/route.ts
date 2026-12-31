import { NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminServer'
import { ErroApi, lerCorpo, lerIdNumerico, responderErro } from '@/lib/erroApi'
import { createAdminClient } from '@/lib/supabase/admin'

/** Baixa manual ou estorno do pagamento de um jogo (só admin). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await exigirAdmin()
    const id = lerIdNumerico((await params).id)
    const { status_pagamento } = await lerCorpo(req)
    if (status_pagamento !== 'pago' && status_pagamento !== 'pendente') throw new ErroApi('Situação de pagamento inválida')
    const { data, error } = await createAdminClient().from('jogos').update({ status_pagamento }).eq('id', id).select('id')
    if (error) throw error
    if (!data.length) throw new ErroApi('Jogo não encontrado', 404)
    return NextResponse.json({ ok: true })
  } catch (err) { return responderErro('api/jogos/[id]', err) }
}
