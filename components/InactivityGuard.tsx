'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

const TIMEOUT_MS = 3 * 60 * 1000 // 3 minutos
const CHAVE = 'ultima_atividade'
const EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'] as const

export function InactivityGuard() {
  const router = useRouter()
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    async function logout() {
      const supabase = createClient()
      // Só neste aparelho: o padrão do Supabase derruba a conta em todos os outros
      await supabase.auth.signOut({ scope: 'local' })
      sessionStorage.clear()
      router.push('/login')
    }

    // As abas dividem o mesmo login: o uso em qualquer uma delas conta para todas
    let ultima = 0
    function lerUltima() {
      try {
        const outra = Number(localStorage.getItem(CHAVE)) || 0
        return outra > ultima && outra <= Date.now() ? outra : ultima
      } catch { return ultima }
    }

    function agendar(ms: number) {
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => {
        const resta = TIMEOUT_MS - (Date.now() - lerUltima())
        if (resta > 0) agendar(resta)
        else logout()
      }, ms)
    }

    function reset() {
      const agora = Date.now()
      if (agora - ultima < 1000) return
      ultima = agora
      try { localStorage.setItem(CHAVE, String(agora)) } catch { /* sem armazenamento: vale só nesta aba */ }
      agendar(TIMEOUT_MS)
    }

    EVENTS.forEach(e => window.addEventListener(e, reset, { passive: true }))
    reset()

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
      EVENTS.forEach(e => window.removeEventListener(e, reset))
    }
  }, [router])

  return null
}
