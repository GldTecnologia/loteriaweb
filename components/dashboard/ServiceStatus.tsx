import { cn } from '@/lib/utils'
import type { ServiceStatus as Servico } from '@/types/dashboard'
import { dataHora } from './Painel'

const ESTADOS: Record<Servico['status'], { rotulo: string; ponto: string; texto: string }> = {
  online:      { rotulo: 'Operacional',    ponto: 'bg-sucesso',   texto: 'text-sucesso' },
  offline:     { rotulo: 'Desconectado',   ponto: 'bg-erro',      texto: 'text-erro' },
  running:     { rotulo: 'Em execução',    ponto: 'bg-principal', texto: 'text-principal' },
  waiting:     { rotulo: 'Aguardando',     ponto: 'bg-atencao',   texto: 'text-amber-800' },
  error:       { rotulo: 'Erro',           ponto: 'bg-erro',      texto: 'text-erro' },
  unavailable: { rotulo: 'Não disponível', ponto: 'bg-slate-400', texto: 'text-slate-500' },
}

export function ServiceStatus({ servicos }: { servicos: Servico[] }) {
  return (
    <ul className="divide-y divide-slate-200">
      {servicos.map(s => {
        const e = ESTADOS[s.status]
        return (
          <li key={s.id} className="py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <span className="text-sm font-medium text-slate-900">{s.name}</span>
              <span className={cn('inline-flex items-center gap-1.5 text-xs font-semibold', e.texto)}><span className={cn('h-2 w-2 rounded-full', e.ponto)} aria-hidden />{e.rotulo}</span>
            </div>
            {s.detail && <p className="mt-0.5 break-words text-[13px] text-slate-600">{s.detail}</p>}
            {(s.lastExecution || s.nextExecution) && (
              <p className="mt-0.5 flex flex-wrap gap-x-4 text-xs text-slate-500">
                {s.lastExecution && <span>Última: {dataHora(s.lastExecution)}</span>}
                {s.nextExecution && <span>Próxima: {dataHora(s.nextExecution)}</span>}
              </p>
            )}
          </li>
        )
      })}
    </ul>
  )
}
