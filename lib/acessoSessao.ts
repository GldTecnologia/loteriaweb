// lib/acessoSessao.ts — sessão de participante (login por WhatsApp ou token), ASSINADA pelo servidor.
// Usa Web Crypto: funciona no proxy e nas rotas. O navegador não consegue forjar o cookie.

export const COOKIE_ACESSO = 'acesso'

export interface Acesso {
  tipo: 'whatsapp' | 'token'
  tel?: string        // 55DDDNÚMERO (login por WhatsApp)
  nome?: string       // nome do token
  bolao?: number
  exp: number         // epoch ms
}

const enc = new TextEncoder()

function segredo(): string {
  return process.env.ACESSO_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || ''
}

function b64url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
function deB64url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
  return Uint8Array.from(b, c => c.charCodeAt(0))
}

async function assinatura(dados: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(segredo()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(dados))))
}

export async function assinarAcesso(a: Acesso): Promise<string> {
  if (!segredo()) throw new Error('ACESSO_SECRET/SUPABASE_SERVICE_ROLE_KEY ausente')
  const corpo = b64url(enc.encode(JSON.stringify(a)))
  return `${corpo}.${await assinatura(corpo)}`
}

/** Valida assinatura e validade. null se inválido/expirado. */
export async function lerAcesso(valor: string | undefined | null): Promise<Acesso | null> {
  if (!valor || !segredo()) return null
  const [corpo, sig] = valor.split('.')
  if (!corpo || !sig) return null
  const esperado = await assinatura(corpo)
  if (esperado.length !== sig.length) return null
  let dif = 0
  for (let i = 0; i < sig.length; i++) dif |= esperado.charCodeAt(i) ^ sig.charCodeAt(i)
  if (dif !== 0) return null
  try {
    const a = JSON.parse(new TextDecoder().decode(deB64url(corpo))) as Acesso
    return a.exp > Date.now() ? a : null
  } catch { return null }
}

export function opcoesCookie(exp: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    expires: new Date(exp),
  }
}
