import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CARTAO } from './Painel'

const CORES = { azul: 'bg-[#EAF4FC] text-principal', verde: 'bg-[#EDF8F2] text-sucesso' }

/** value null = a consulta falhou: avisa em vez de mostrar zero. */
export function DashboardKpiCard({ title, value, description, icon: Icone, color, loading, onClick }: {
  title: string; value: string | null; description: string; icon: LucideIcon; color: keyof typeof CORES; loading?: boolean; onClick?: () => void
}) {
  const Elemento = onClick ? 'button' : 'div'
  return (
    <Elemento
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={cn(CARTAO, 'flex min-h-[132px] min-w-0 flex-col p-4 text-left sm:p-5', onClick && 'transition-colors duration-150 hover:border-[#98C6E8]')}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="text-sm font-medium text-slate-600">{title}</span>
        <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-lg sm:h-10 sm:w-10', CORES[color])}><Icone className="h-5 w-5" aria-hidden /></span>
      </span>
      {loading
        ? <span className="mt-2 block h-9 w-24 max-w-full animate-pulse rounded bg-slate-200" />
        : value === null
          ? <span className="mt-2 block text-base font-semibold leading-9 text-erro">Não disponível</span>
          : <span className={cn('mt-2 block font-titulo font-extrabold leading-9 tracking-tight tabular-nums text-slate-900', value.length > 12 ? 'text-[15px] min-[390px]:text-[17px] sm:text-[28px] xl:text-[22px]' : value.length > 9 ? 'text-xl sm:text-[28px]' : 'text-[28px] sm:text-[32px]')}>{value}</span>}
      <span className="mt-auto block pt-1 text-xs text-slate-500">{value === null && !loading ? 'Falha ao consultar os jogos' : description}</span>
    </Elemento>
  )
}
