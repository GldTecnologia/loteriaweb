// components/dashboard/Painel.tsx — moldura dos blocos do Dashboard
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export const CARTAO = 'rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)]'

export function Painel({ id, titulo, legenda, acao, className, children }: {
  id?: string; titulo: string; legenda?: ReactNode; acao?: ReactNode; className?: string; children: ReactNode
}) {
  return (
    <section id={id} aria-label={titulo} className={cn(CARTAO, 'min-w-0 scroll-mt-20 p-5 sm:p-6', className)}>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 className="font-titulo text-lg font-bold text-slate-900">{titulo}</h2>
          {legenda && <p className="mt-0.5 text-sm text-slate-500">{legenda}</p>}
        </div>
        {acao}
      </div>
      {children}
    </section>
  )
}

/** Data e hora curtas de Brasília: "31/12/2026 às 20:00". */
export function dataHora(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).replace(',', ' às')
}
