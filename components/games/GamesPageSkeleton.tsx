import { CARTAO } from '@/components/dashboard/Painel'
import { cn } from '@/lib/utils'

const Barra = ({ className }: { className: string }) => <div className={cn('animate-pulse rounded bg-slate-200', className)} />

export function GamesPageSkeleton() {
  return (
    <div data-largura="total" role="status" aria-label="Carregando bolão" className="space-y-4">
      <Barra className="h-12 w-56" />
      <div className={cn(CARTAO, 'flex h-44 items-center gap-6 p-5 xl:h-[92px]')}><Barra className="h-8 w-40" /><Barra className="h-8 flex-1" /></div>
      <div className="grid gap-4 xl:grid-cols-12 xl:gap-5">
        <div className="space-y-4 xl:col-span-8">
          <div className={cn(CARTAO, 'h-96 space-y-4 p-5 sm:h-[226px]')}><Barra className="h-6 w-48" /><Barra className="h-10" /><Barra className="h-10" /></div>
          <div className={cn(CARTAO, 'h-[540px] space-y-4 p-5')}><Barra className="h-6 w-48" /><Barra className="h-9" /><Barra className="h-80" /></div>
        </div>
        <div className={cn(CARTAO, 'h-[400px] space-y-4 p-5 xl:col-span-4')}><Barra className="h-6 w-36" /><Barra className="h-24" /><Barra className="h-12" /></div>
      </div>
    </div>
  )
}
