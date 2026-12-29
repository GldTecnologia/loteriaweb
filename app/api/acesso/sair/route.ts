import { NextResponse } from 'next/server'
import { COOKIE_ACESSO } from '@/lib/acessoSessao'

export async function POST() {
  const res = NextResponse.json({ ok: true })
  res.cookies.set(COOKIE_ACESSO, '', { path: '/', maxAge: 0 })
  res.cookies.set('token_acesso_ok', '', { path: '/', maxAge: 0 })
  res.cookies.set('token_nome', '', { path: '/', maxAge: 0 })
  return res
}
