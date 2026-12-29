import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { lerAcesso, COOKIE_ACESSO } from '@/lib/acessoSessao'

// Quem está logado como participante (para pré-preencher o WhatsApp na tela de jogos)
export async function GET() {
  const a = await lerAcesso((await cookies()).get(COOKIE_ACESSO)?.value)
  if (!a) return NextResponse.json({ logado: false })
  return NextResponse.json({ logado: true, tipo: a.tipo, telefone: a.tel ?? null, nome: a.nome ?? null, expira: a.exp })
}
