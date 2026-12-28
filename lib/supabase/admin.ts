import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Client com service role — SOMENTE no servidor (rotas /api, robô do WhatsApp).
// Necessário para as tabelas cobrancas/comprovantes (RLS sem policies públicas)
// e para dar baixa em jogos sem depender do navegador.
let cache: SupabaseClient | null = null

export function createAdminClient(): SupabaseClient {
  if (cache) return cache
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY não configurada no .env.local')
  }
  cache = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  return cache
}
