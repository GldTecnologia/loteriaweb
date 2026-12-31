import { Check, Circle, Clock, LoaderCircle, Minus, X, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { TimelineStep } from '@/types/dashboard'
import { dataHora } from './Painel'

const ESTADOS: Record<TimelineStep['status'], { rotulo: string; icone: LucideIcon; marca: string; texto: string }> = {
  completed:   { rotulo: 'Concluído',      icone: Check,        marca: 'border-sucesso bg-sucesso text-white',        texto: 'text-sucesso' },
  in_progress: { rotulo: 'Em andamento',   icone: LoaderCircle, marca: 'border-principal bg-[#EAF4FC] text-principal', texto: 'text-principal' },
  waiting:     { rotulo: 'Aguardando',     icone: Clock,        marca: 'border-atencao bg-amber-50 text-atencao',      texto: 'text-amber-800' },
  pending:     { rotulo: 'Pendente',       icone: Circle,       marca: 'border-slate-300 bg-white text-slate-400',     texto: 'text-slate-500' },
  error:       { rotulo: 'Erro',           icone: X,            marca: 'border-erro bg-red-50 text-erro',              texto: 'text-erro' },
  unavailable: { rotulo: 'Não disponível', icone: Minus,        marca: 'border-slate-300 bg-slate-100 text-slate-500', texto: 'text-slate-500' },
}

export function PoolTimeline({ etapas }: { etapas: TimelineStep[] }) {
  return (
    <ol>
      {etapas.map((e, i) => {
        const s = ESTADOS[e.status], Icone = s.icone
        const detalhe = [e.description, e.completedAt && dataHora(e.completedAt)].filter(Boolean).join(' · ')
        return (
          <li key={e.id} className="relative flex gap-4 pb-5 last:pb-0">
            {i < etapas.length - 1 && <span className={cn('absolute bottom-0 left-[15px] top-8 w-0.5', e.status === 'completed' ? 'bg-sucesso' : 'bg-slate-200')} aria-hidden />}
            <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-full border-2', s.marca)}><Icone className="h-4 w-4" aria-hidden /></span>
            <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 pt-1">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">{e.title}</p>
                {detalhe && <p className="text-[13px] text-slate-500">{detalhe}</p>}
              </div>
              <span className={cn('text-xs font-medium', s.texto)}>{s.rotulo}</span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
