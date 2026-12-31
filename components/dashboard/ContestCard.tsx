'use client'

import Link from 'next/link'
import { ListTree, Settings2, Ticket } from 'lucide-react'
import { ModalidadeLogo } from '@/components/ModalidadeLogo'
import { Button } from '@/components/ui/button'
import { Dados } from '@/components/ui/pagina'
import { useAgora } from '@/hooks/useAgora'
import { corModalidade, fundoModalidade } from '@/lib/modalidades'
import { cn, formatBRL, formatDate, formatarPrazo } from '@/lib/utils'
import type { ContestSummary, SituacaoConcurso } from '@/types/dashboard'
import { ContestCountdown } from './ContestCountdown'
import { CARTAO } from './Painel'

const VERDE = 'bg-[#DDF3E8] text-[#0F5F45]', CINZA = 'bg-slate-200 text-slate-700', AMBAR = 'bg-amber-100 text-amber-900', AZUL = 'bg-[#DCECFA] text-[#075E9F]'
const SITUACAO: Record<SituacaoConcurso, { rotulo: string; cor: string }> = {
  aberto:                 { rotulo: 'Aberto', cor: VERDE },
  encerrado:              { rotulo: 'Encerrado', cor: CINZA },
  aguardando_sorteio:     { rotulo: 'Aguardando sorteio', cor: AMBAR },
  aguardando_resultado:   { rotulo: 'Aguardando resultado', cor: AMBAR },
  resultado_disponivel:   { rotulo: 'Resultado publicado', cor: AZUL },
  aguardando_conferencia: { rotulo: 'Aguardando conferência', cor: AMBAR },
  em_conferencia:         { rotulo: 'Em conferência', cor: AZUL },
  conferido:              { rotulo: 'Conferido', cor: VERDE },
  finalizado:             { rotulo: 'Finalizado', cor: CINZA },
}

const ou = (v: number | null, f: (n: number) => string = String) => v === null ? 'Não disponível' : f(v)

export function ContestCard({ concurso: c, admin, selecionado, onDetalhes }: {
  concurso: ContestSummary; admin: boolean; selecionado: boolean; onDetalhes: () => void
}) {
  const agora = useAgora()
  // O prazo pode vencer com a tela aberta
  const recebeJogos = c.acceptsBets && (!c.registrationDeadline || agora < Date.parse(c.registrationDeadline))
  const situacao = SITUACAO[c.status === 'aberto' && !recebeJogos ? 'aguardando_sorteio' : c.status]
  const cor = corModalidade(c.modality)

  return (
    <article aria-label={`${c.modality}, concurso ${c.contestNumber}`} className={cn(CARTAO, 'flex min-w-0 flex-col overflow-hidden', selecionado && 'border-principal')}>
      <div className="space-y-4 p-5 sm:p-6" style={{ background: fundoModalidade(c.modality) }}>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-2xl sm:text-[28px]"><ModalidadeLogo modalidade={c.modality} /></h3>
            {c.specialName && <p className="mt-1.5 break-words text-sm font-medium text-slate-700">{c.specialName}</p>}
          </div>
          <div className="shrink-0 text-right">
            <p className="text-xs text-slate-600">Concurso</p>
            <p className="font-titulo text-2xl font-extrabold tabular-nums tracking-tight" style={{ color: cor }}>{c.contestNumber}</p>
          </div>
        </div>
        <ContestCountdown drawAt={c.drawAt} status={c.status} />
      </div>
      <div className="flex flex-1 flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-slate-600">
          <span className={cn('rounded-md px-2 py-1 text-xs font-semibold', situacao.cor)}>{situacao.rotulo}</span>
          {recebeJogos && c.registrationDeadline && <span>Apostas até {formatarPrazo(new Date(c.registrationDeadline))}</span>}
        </div>
        <div>
          <p className="text-xs text-slate-500">Prêmio estimado</p>
          <p className="font-titulo text-xl font-extrabold tabular-nums tracking-tight text-slate-900 sm:text-2xl">
            {c.estimatedPrize > 0 ? formatBRL(c.estimatedPrize) : 'Não informado'}
          </p>
        </div>
        <Dados itens={[
          { rotulo: 'Data do sorteio', valor: formatDate(c.drawDate) },
          { rotulo: 'Horário', valor: c.drawTime ?? 'Não informado' },
          { rotulo: 'Valor da cota', valor: formatBRL(c.shareValue) },
          { rotulo: 'Jogos', valor: ou(c.totalGames) },
          { rotulo: 'Participantes', valor: ou(c.totalParticipants) },
          ...(c.totalCollected === undefined ? [] : [{ rotulo: 'Arrecadado', valor: ou(c.totalCollected, formatBRL) }]),
        ]} />
        <div className="mt-auto flex flex-wrap gap-2">
          {recebeJogos && (
            <Button asChild className="flex-1 sm:flex-none"><Link href={`/jogos?bolao=${c.poolId}`}><Ticket className="h-4 w-4" />Incluir jogos</Link></Button>
          )}
          <Button variant="outline" className="flex-1 sm:flex-none" onClick={onDetalhes}><ListTree className="h-4 w-4" />Ver detalhes</Button>
          {admin && (
            <Button asChild variant="outline" className="flex-1 sm:flex-none"><Link href="/boloes"><Settings2 className="h-4 w-4" />Gerenciar bolão</Link></Button>
          )}
        </div>
      </div>
    </article>
  )
}
