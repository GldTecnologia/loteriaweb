import { cn } from '@/lib/utils'
import { CARTAO } from './Painel'

const Barra = ({ className }: { className: string }) => <div className={cn('animate-pulse rounded bg-slate-200', className)} />

/** Blocos abaixo dos indicadores, com as dimensões do conteúdo final. */
export function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Carregando dados" className="space-y-6">
      <div>
        <Barra className="mb-4 h-6 w-52" />
        <div className={cn(CARTAO, 'min-h-[430px] space-y-5 p-6 sm:min-h-[390px]')}>
          <div className="flex justify-between"><Barra className="h-8 w-40" /><Barra className="h-8 w-20" /></div>
          <Barra className="h-16 max-w-sm" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">{Array.from({ length: 7 }, (_, i) => <Barra key={i} className="h-10" />)}</div>
          <Barra className="h-10 w-64 max-w-full" />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-5">
        <div className={cn(CARTAO, 'h-[500px] space-y-6 p-6 lg:col-span-3')}>{Array.from({ length: 7 }, (_, i) => <Barra key={i} className="h-9" />)}</div>
        <div className={cn(CARTAO, 'h-[380px] space-y-5 p-6 lg:col-span-2')}>{Array.from({ length: 5 }, (_, i) => <Barra key={i} className="h-11" />)}</div>
      </div>
    </div>
  )
}
