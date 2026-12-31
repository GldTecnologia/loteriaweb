'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, LogOut, Settings } from 'lucide-react'
import type { Sessao } from '@/hooks/useSessao'

function iniciais(nome: string) {
  const p = nome.split(/[\s._-]+/).filter(Boolean)
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase() || '?'
}

export function MenuConta({ sessao, onSair }: { sessao: Sessao | null; onSair: () => void }) {
  const [aberto, setAberto] = useState(false)
  const raiz = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => { if (!raiz.current?.contains(e.target as Node)) setAberto(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false) }
    document.addEventListener('pointerdown', fora)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', esc) }
  }, [aberto])

  if (!sessao) return <span className="h-9 w-9 rounded-full bg-white/15" aria-hidden />
  const item = 'flex min-h-11 w-full items-center gap-3 px-4 text-sm text-slate-700 transition-colors hover:bg-slate-100'

  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        onClick={() => setAberto(a => !a)}
        aria-expanded={aberto}
        aria-label={`Conta de ${sessao.nome}`}
        className="flex min-h-11 items-center gap-2.5 rounded-lg pl-2 pr-1 transition-colors hover:bg-white/10 focus-visible:outline-white"
      >
        <span className="hidden max-w-48 text-right leading-tight md:block">
          <span className="block truncate text-sm font-semibold">{sessao.nome}</span>
          <span className="block truncate text-xs text-blue-100">{sessao.perfil}</span>
        </span>
        <span className="grid h-9 w-9 place-items-center rounded-full bg-white text-sm font-bold text-[#06254B]" aria-hidden>{iniciais(sessao.nome)}</span>
        <ChevronDown className="hidden h-4 w-4 md:block" aria-hidden />
      </button>
      {aberto && (
        <div className="absolute right-0 top-full mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-lg">
          <div className="border-b border-slate-200 px-4 py-3">
            <p className="truncate text-sm font-semibold">{sessao.nome}</p>
            {sessao.email && <p className="truncate text-xs text-slate-500">{sessao.email}</p>}
            <p className="mt-1 text-xs text-slate-500">{sessao.perfil}</p>
          </div>
          {sessao.admin && (
            <Link href="/configuracoes" onClick={() => setAberto(false)} className={item}><Settings className="h-5 w-5" aria-hidden />Configurações</Link>
          )}
          <button type="button" onClick={onSair} className={item}><LogOut className="h-5 w-5" aria-hidden />Sair</button>
        </div>
      )}
    </div>
  )
}
