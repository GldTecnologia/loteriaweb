import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { isAdminEmail } from '@/lib/auth'

export interface Sessao { admin: boolean; porEmail: boolean; nome: string; perfil: string; email?: string }

/** Quem está logado, só para montar a tela: a autorização é validada no servidor. */
export function useSessao(): Sessao | null {
  const [sessao, setSessao] = useState<Sessao | null>(null)
  useEffect(() => {
    let ativo = true
    async function carregar() {
      const { data: { user } } = await createClient().auth.getUser()
      let s: Sessao
      if (user) {
        const admin = isAdminEmail(user.email)
        const nome = user.user_metadata?.name || user.user_metadata?.full_name || user.email?.split('@')[0] || 'Usuário'
        s = { admin, porEmail: true, nome, perfil: admin ? 'Administrador' : 'Usuário', email: user.email }
      } else {
        const a = await fetch('/api/acesso/me').then(r => r.json()).catch(() => null)
        s = { admin: false, porEmail: false, nome: a?.nome || 'Participante', perfil: a?.nome ? 'Participante' : 'Acesso pelo WhatsApp' }
      }
      if (ativo) setSessao(s)
    }
    carregar()
    return () => { ativo = false }
  }, [])
  return sessao
}
