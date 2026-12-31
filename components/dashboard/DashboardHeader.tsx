import { RefreshCw } from 'lucide-react'
import { INTERVALOS } from '@/hooks/useDashboard'
import { cn } from '@/lib/utils'

export function DashboardHeader({ atualizadoEm, buscando, onAtualizar, intervalo, onIntervalo, children }: {
  atualizadoEm?: string; buscando: boolean; onAtualizar: () => void
  intervalo: number; onIntervalo: (min: number) => void; children: React.ReactNode
}) {
  const hora = atualizadoEm && new Date(atualizadoEm).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
  return (
    <header className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
      <div className="min-w-0">
        <h1 className="font-titulo text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[28px] sm:leading-9">Visão geral</h1>
        <p className="mt-1 text-sm text-slate-500">Acompanhamento dos bolões e concursos.</p>
      </div>
      <div className="flex min-w-0 flex-col gap-2 xl:items-end">
        {children}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span role="status">{buscando ? 'Atualizando' : hora ? `Atualizado às ${hora}` : 'Sem dados carregados'}</span>
          <label className="flex items-center gap-1.5">
            Automática:
            <select value={intervalo} onChange={e => onIntervalo(Number(e.target.value))} className="h-8 rounded-md border border-slate-200 bg-white px-1.5 text-xs text-slate-700">
              {INTERVALOS.map(m => <option key={m} value={m}>{m ? `a cada ${m} min` : 'desligada'}</option>)}
            </select>
          </label>
          <button type="button" onClick={onAtualizar} disabled={buscando} className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 font-medium text-principal transition-colors hover:bg-[#EAF4FC] disabled:opacity-60">
            <RefreshCw className={cn('h-3.5 w-3.5', buscando && 'animate-spin')} aria-hidden />
            Atualizar
          </button>
        </div>
      </div>
    </header>
  )
}
