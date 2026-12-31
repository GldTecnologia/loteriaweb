import { NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminServer'
import { lerCorpo, responderErro } from '@/lib/erroApi'
import { createAdminClient } from '@/lib/supabase/admin'
import { validarBolao, validarIdentificacao } from '@/lib/validarBolao'

/** Cria um bolão aberto (só admin). */
export async function POST(req: Request) {
  try {
    const created_by = await exigirAdmin()
    const corpo = await lerCorpo(req)
    const { error } = await createAdminClient().from('boloes')
      .insert({ ...validarBolao(corpo), ...validarIdentificacao(corpo), status: 'aberto', created_by })
    if (error) throw error
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (err) { return responderErro('api/boloes', err) }
}
