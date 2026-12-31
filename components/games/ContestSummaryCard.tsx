import type { ReactNode } from 'react'
import { Clock, Lock } from 'lucide-react'
import { ModalidadeLogo } from '@/components/ModalidadeLogo'
import { corModalidade, fundoModalidade } from '@/lib/modalidades'
import { cn, formatBRL, formatDate, formatarPrazo, prazoApostas } from '@/lib/utils'
import type { Bolao } from '@/types'

function Grupo({ rotulo, className, children }: { rotulo: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn('min-w-0 xl:border-l xl:border-slate-900/10 xl:pl-5', className)}>
      <dt className="text-xs text-slate-600">{rotulo}</dt>
      <dd className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900">{children}</dd>
    </div>
  )
}

/** Identificação compacta do concurso: uma linha no notebook, grupos em duas colunas no celular. */
export function ContestSummaryCard({ bolao, aberto }: { bolao: Bolao; aberto: boolean }) {
  const cor = corModalidade(bolao.modalidade)
  const prazo = prazoApostas(bolao)
  const Icone = aberto ? Clock : Lock
  return (
    <section
      aria-label={`${bolao.modalidade}, concurso ${bolao.concurso}`}
      className="flex flex-col gap-4 rounded-xl border border-slate-200 p-4 sm:p-5 xl:flex-row xl:items-center xl:gap-6"
      style={{ background: fundoModalidade(bolao.modalidade) }}
    >
      <div className="min-w-0 xl:max-w-60 xl:shrink-0">
        <p className="text-[26px] sm:text-[28px]"><ModalidadeLogo modalidade={bolao.modalidade} /></p>
        {bolao.descricao && <p className="mt-1.5 break-words text-sm font-medium text-slate-700">{bolao.descricao}</p>}
      </div>
      <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4 xl:flex xl:flex-wrap xl:justify-between xl:gap-x-5">
        <Grupo rotulo="Concurso"><span className="font-titulo text-xl font-extrabold leading-6" style={{ color: cor }}>{bolao.concurso}</span></Grupo>
        <Grupo rotulo="Sorteio">{formatDate(bolao.data_sorteio)}{bolao.hora_sorteio && ` às ${bolao.hora_sorteio.slice(0, 5)}`}</Grupo>
        <Grupo rotulo="Prêmio estimado" className="max-md:col-span-2 max-md:row-start-3">
          <span className="whitespace-nowrap font-titulo text-xl font-extrabold leading-6 tracking-tight" style={{ color: cor }}>{formatBRL(bolao.valor_premio_inicial)}</span>
        </Grupo>
        <Grupo rotulo="Prazo de inclusão" className="max-md:col-span-2">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {prazo ? formatarPrazo(prazo) : 'Não informado'}
            <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs', aberto ? 'bg-white text-sucesso' : 'bg-red-100 text-red-800')}>
              <Icone className="h-3.5 w-3.5" aria-hidden />{aberto ? 'Aberto' : 'Encerrado'}
            </span>
          </span>
        </Grupo>
      </dl>
    </section>
  )
}
