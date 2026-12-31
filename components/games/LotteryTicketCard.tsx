import { CircleDot, Eraser, MousePointer2, Plus, Shuffle, Ticket, type LucideIcon } from 'lucide-react'
import { NumberPicker } from '@/components/NumberPicker'
import { CARTAO } from '@/components/dashboard/Painel'
import { Button } from '@/components/ui/button'
import { corModalidade } from '@/lib/modalidades'
import { cn } from '@/lib/utils'
import type { Modalidade } from '@/types'

function Ferramenta({ icone: Icone, children, ...props }: { icone: LucideIcon; children: React.ReactNode; onClick: () => void; disabled: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[13px] font-medium text-slate-700 transition-colors duration-150 enabled:hover:border-slate-300 enabled:hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-400 sm:min-h-9"
    >
      <Icone className="h-4 w-4 shrink-0" aria-hidden />{children}
    </button>
  )
}

export function LotteryTicketCard({ modalidade, dezenas, maxJogos, restantes, selecionados, onSelecionar, onSurpresinha, onCompletar, onGlobo, onAdicionar, verificando, bloqueado }: {
  modalidade: Modalidade; dezenas: number; maxJogos: number
  /** Jogos que o participante ainda pode incluir; null = nome ainda não informado */
  restantes: number | null
  selecionados: number[]; onSelecionar: (n: number[]) => void
  onSurpresinha: () => void; onCompletar: () => void; onGlobo: () => void; onAdicionar: () => void
  verificando: boolean; bloqueado: boolean
}) {
  const cor = corModalidade(modalidade)
  const n = selecionados.length
  const completo = n === dezenas
  return (
    <section aria-labelledby="titulo-volante" className={cn(CARTAO, 'p-4 sm:p-5')}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div>
          <h2 id="titulo-volante" className="flex items-center gap-2 font-titulo text-base font-bold text-slate-900 sm:text-[17px]">
            <Ticket className="h-5 w-5" style={{ color: cor }} aria-hidden />Volante de apostas
          </h2>
          <p className="mt-0.5 text-[13px] text-slate-500">
            {dezenas} dezenas por jogo · Máximo de {maxJogos} {maxJogos === 1 ? 'jogo' : 'jogos'} por participante
          </p>
        </div>
        {restantes !== null && (
          <span className={cn('rounded-md px-2 py-1 text-xs font-semibold', restantes > 0 ? 'bg-[#EDF8F2] text-sucesso' : 'bg-red-100 text-red-800')}>
            {restantes > 0 ? `${restantes} ${restantes === 1 ? 'restante' : 'restantes'}` : 'Limite atingido'}
          </span>
        )}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <Ferramenta icone={Shuffle} onClick={onSurpresinha} disabled={bloqueado}>Surpresinha</Ferramenta>
        <Ferramenta icone={CircleDot} onClick={onGlobo} disabled={bloqueado}>Sortear no globo</Ferramenta>
        <Ferramenta icone={Plus} onClick={onCompletar} disabled={bloqueado || n === 0 || completo}>
          Completar{n > 0 && !completo && ` (${dezenas - n})`}
        </Ferramenta>
        <Ferramenta icone={Eraser} onClick={() => onSelecionar([])} disabled={bloqueado || n === 0}>Limpar seleção</Ferramenta>
        <p className="col-span-2 flex items-center gap-1.5 text-xs text-slate-500 sm:hidden 2xl:ml-auto 2xl:flex">
          <MousePointer2 className="h-3.5 w-3.5" aria-hidden />Ou escolha as dezenas
        </p>
      </div>

      <NumberPicker modalidade={modalidade} quantidade={dezenas} selecionados={selecionados} onChange={onSelecionar} desabilitado={bloqueado} />

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
        <div className="flex-1">
          <p className="mb-1.5 text-sm text-slate-600" aria-live="polite">
            Selecionados: <strong className="tabular-nums text-slate-900">{n} / {dezenas}</strong>
          </p>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-200" aria-hidden>
            <div className="h-full rounded-full transition-[width] duration-150" style={{ width: `${Math.min(100, (n / dezenas) * 100)}%`, background: cor }} />
          </div>
        </div>
        <Button
          type="button"
          onClick={onAdicionar}
          disabled={bloqueado || !completo || verificando}
          loading={verificando}
          className="h-11 px-6 font-semibold hover:brightness-90 disabled:bg-slate-300 disabled:text-slate-600 disabled:opacity-100"
          style={bloqueado || !completo ? undefined : { background: cor }}
        >
          {!verificando && <Plus className="h-4 w-4" aria-hidden />}
          {verificando ? 'Verificando...' : 'Adicionar à lista'}
        </Button>
      </div>
    </section>
  )
}
