import { CheckCircle2, QrCode, Tickets, Trash2 } from 'lucide-react'
import { CARTAO } from '@/components/dashboard/Painel'
import { Button } from '@/components/ui/button'
import { corModalidade } from '@/lib/modalidades'
import { cn, formatBRL, pad2, valorLote } from '@/lib/utils'
import type { JogoStaging } from '@/types'

function Item({ jogo, cor, onRemover, desabilitado }: { jogo: JogoStaging; cor: string; onRemover: () => void; desabilitado: boolean }) {
  return (
    <li className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <span className="shrink-0 rounded px-1.5 py-0.5 text-xs tabular-nums" style={{ background: `${cor}18`, color: cor }}>#{jogo.sequencia}</span>
            <span className="truncate" title={jogo.participante}>{jogo.participante}</span>
          </p>
          {jogo.chavePix && (
            <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
              <QrCode className="h-3 w-3 shrink-0" aria-hidden /><span className="truncate" title={jogo.chavePix}>PIX: {jogo.chavePix}</span>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onRemover}
          disabled={desabilitado}
          aria-label={`Remover jogo ${jogo.sequencia} de ${jogo.participante}`}
          className="-mr-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-400 transition-colors enabled:hover:bg-red-50 enabled:hover:text-erro disabled:opacity-50 sm:h-9 sm:w-9"
        >
          <Trash2 className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <ul aria-label="Dezenas" className="mt-2 flex flex-wrap gap-1">
        {jogo.numeros.map(n => (
          <li key={n} className="grid h-7 w-7 place-items-center rounded-full text-xs font-semibold tabular-nums text-white" style={{ background: cor }}>{pad2(n)}</li>
        ))}
      </ul>
    </li>
  )
}

export function GamesListPanel({ modalidade, jogos, contagemDe, usados, salvos, maxJogos, valorCota, onRemover, onConfirmar, salvando, bloqueado }: {
  modalidade: string; jogos: JogoStaging[]
  /** Participante a quem a contagem se refere, quando a lista tem mais de um */
  contagemDe: string
  /** Jogos desse participante: já registrados + na lista */
  usados: number; salvos: number; maxJogos: number
  valorCota: number; onRemover: (id: string) => void; onConfirmar: () => void; salvando: boolean; bloqueado: boolean
}) {
  const cor = corModalidade(modalidade)
  const participantes = new Set(jogos.map(j => j.participante)).size
  const variosNomes = jogos.some(j => j.participante !== contagemDe)
  return (
    <section aria-labelledby="titulo-lista" className={cn(CARTAO, 'flex flex-col xl:max-h-[calc(100dvh-112px)]')}>
      <div className="shrink-0 p-4 pb-3 sm:p-5 sm:pb-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="titulo-lista" className="flex items-center gap-2 font-titulo text-base font-bold text-slate-900 sm:text-[17px]">
            <Tickets className="h-5 w-5 text-principal" aria-hidden />Lista de jogos
          </h2>
          <span className="text-sm font-semibold tabular-nums text-slate-700">{usados} de {maxJogos}</span>
        </div>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-200" aria-hidden>
          <div className="h-full rounded-full bg-principal transition-[width] duration-150" style={{ width: `${Math.min(100, (usados / maxJogos) * 100)}%` }} />
        </div>
        {(salvos > 0 || variosNomes) && (
          <p className="mt-1.5 text-xs text-slate-500">
            {variosNomes && `Contagem de ${contagemDe}. `}
            {salvos > 0 && `${salvos} ${salvos === 1 ? 'jogo já registrado' : 'jogos já registrados'} neste bolão.`}
          </p>
        )}
      </div>

      <div className="min-h-0 flex-1 px-4 sm:px-5 xl:overflow-y-auto">
        {jogos.length === 0 ? (
          <div className="flex flex-col items-center pb-6 pt-3 text-center">
            <Tickets className="mb-2 h-10 w-10 text-slate-300" aria-hidden />
            <p className="text-sm font-medium text-slate-700">Nenhum jogo adicionado</p>
            <p className="mt-0.5 text-xs text-slate-500">Os jogos adicionados serão apresentados aqui.</p>
          </div>
        ) : (
          <ul className="space-y-2 pb-4">
            {jogos.map(j => <Item key={j.tempId} jogo={j} cor={cor} onRemover={() => onRemover(j.tempId)} desabilitado={salvando} />)}
          </ul>
        )}
      </div>

      <div className="shrink-0 space-y-3 rounded-b-xl border-t border-slate-200 bg-slate-50 p-4 sm:p-5">
        <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-slate-500">Jogos na lista</dt><dd className="font-semibold tabular-nums">{jogos.length}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-slate-500">Valor da cota</dt><dd className="font-semibold tabular-nums">{formatBRL(Number(valorCota) || 0)}</dd></div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-slate-500">Total{participantes > 1 && ` (${participantes} cotas)`}</dt>
            <dd className="font-titulo text-lg font-extrabold tabular-nums">{formatBRL(jogos.length ? valorLote(valorCota, participantes) : 0)}</dd>
          </div>
        </dl>
        <Button
          type="button"
          onClick={onConfirmar}
          loading={salvando}
          disabled={bloqueado || jogos.length === 0}
          className="h-12 w-full bg-principal font-semibold hover:bg-[#064D83] disabled:bg-slate-300 disabled:text-slate-600 disabled:opacity-100"
        >
          {!salvando && <CheckCircle2 className="h-4 w-4" aria-hidden />}
          {salvando ? 'Confirmando...' : 'Confirmar jogos'}
        </Button>
        <p className="text-center text-xs text-slate-500">Após confirmar, você verá o comprovante e o QR Code PIX.</p>
      </div>
    </section>
  )
}
