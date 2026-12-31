'use client'

import { useAgora } from '@/hooks/useAgora'
import type { SituacaoConcurso } from '@/types/dashboard'

const FINAIS: Partial<Record<SituacaoConcurso, string>> = {
  resultado_disponivel: 'Resultado oficial publicado',
  aguardando_conferencia: 'Resultado publicado, aguardando conferência',
  em_conferencia: 'Conferência em andamento',
  conferido: 'Resultado conferido',
  finalizado: 'Concurso finalizado',
}

const Texto = ({ children }: { children: string }) => <p className="text-base font-semibold text-slate-800">{children}</p>

/** Só conta o tempo até o sorteio: chegar a zero não significa que o sorteio aconteceu. */
export function ContestCountdown({ drawAt, status }: { drawAt: string | null; status: SituacaoConcurso }) {
  const agora = useAgora()
  if (FINAIS[status]) return <Texto>{FINAIS[status]}</Texto>
  if (!drawAt) return <Texto>{status === 'aguardando_resultado' ? 'Aguardando resultado oficial' : 'Horário do sorteio não informado'}</Texto>
  const s = Math.floor((Date.parse(drawAt) - agora) / 1000)
  if (s <= 0) return <Texto>Aguardando resultado oficial</Texto>
  const partes = [
    { v: Math.floor(s / 86400), um: 'dia', n: 'dias' }, { v: Math.floor(s / 3600) % 24, um: 'hora', n: 'horas' },
    { v: Math.floor(s / 60) % 60, um: 'minuto', n: 'minutos' }, { v: s % 60, um: 'segundo', n: 'segundos' },
  ]
  return (
    <div role="timer" aria-label="Tempo até o sorteio" className="grid max-w-sm grid-cols-4 gap-2">
      {partes.map(p => (
        <div key={p.n} className="rounded-lg bg-white/80 px-1 py-2 text-center">
          <span className="block font-titulo text-xl font-extrabold tabular-nums text-slate-900 sm:text-2xl">{String(p.v).padStart(2, '0')}</span>
          <span className="block text-xs text-slate-600">{p.v === 1 ? p.um : p.n}</span>
        </div>
      ))}
    </div>
  )
}
