import { NextResponse } from 'next/server'

/** Erro com mensagem que pode ser mostrada na tela. */
export class ErroApi extends Error {
  constructor(msg: string, public status = 400) { super(msg) }
}

/** ErroApi vai para a tela; qualquer outro vai só para o log, com uma mensagem genérica na tela. */
export function responderErro(rota: string, err: unknown) {
  if (err instanceof ErroApi) return NextResponse.json({ ok: false, erro: err.message }, { status: err.status })
  console.error(`[${rota}]`, (err as Error).message)
  return NextResponse.json({ ok: false, erro: 'Não foi possível concluir. Tente novamente.' }, { status: 500 })
}

/** Corpo JSON da requisição, sempre um objeto. */
export async function lerCorpo(req: Request): Promise<Record<string, unknown>> {
  const corpo = await req.json().catch(() => null)
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) throw new ErroApi('Dados inválidos')
  return corpo
}

export function lerIdNumerico(v: string): number {
  const id = Number(v)
  if (!Number.isInteger(id) || id <= 0) throw new ErroApi('Registro inválido')
  return id
}
