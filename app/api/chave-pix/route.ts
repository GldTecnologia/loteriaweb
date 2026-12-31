import { NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminServer'
import { ErroApi, lerCorpo, responderErro } from '@/lib/erroApi'
import { exigirSessao } from '@/lib/sessaoServer'
import { createAdminClient } from '@/lib/supabase/admin'
import { DICA_PIX, validarChavePix, type TipoPix } from '@/lib/validarPix'

/** Chave PIX que recebe os pagamentos, para montar o QR Code. Qualquer pessoa logada. */
export async function GET() {
  try {
    await exigirSessao()
    const { data, error } = await createAdminClient().from('chave_pix').select('chave, tipo, nome, cidade')
      .order('id', { ascending: false }).limit(1)
    if (error) throw error
    return NextResponse.json({ ok: true, chavePix: data[0] ?? null })
  } catch (err) { return responderErro('api/chave-pix', err) }
}

/** Grava a chave PIX que recebe os pagamentos (só admin). */
export async function PUT(req: Request) {
  try {
    await exigirAdmin()
    const c = await lerCorpo(req)
    const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
    const tipo = texto(c.tipo) as TipoPix, nome = texto(c.nome), cidade = texto(c.cidade)
    if (!nome) throw new ErroApi('Informe o nome do recebedor')
    if (!cidade) throw new ErroApi('Informe a cidade')
    if (!Object.hasOwn(DICA_PIX, tipo)) throw new ErroApi('Tipo de chave inválido')
    const v = validarChavePix(tipo, texto(c.chave))
    if (!v.valido) throw new ErroApi(v.erro ?? 'Chave PIX inválida')

    const db = createAdminClient()
    const dados = { chave: v.formatado ?? texto(c.chave), tipo, nome, cidade }
    // Edita a mesma linha que a tela mostra
    const { data: atual, error: erroLeitura } = await db.from('chave_pix').select('id').order('id', { ascending: false }).limit(1)
    if (erroLeitura) throw erroLeitura
    const { error } = atual.length
      ? await db.from('chave_pix').update(dados).eq('id', atual[0].id)
      : await db.from('chave_pix').insert(dados)
    if (error) throw error
    return NextResponse.json({ ok: true })
  } catch (err) { return responderErro('api/chave-pix', err) }
}
