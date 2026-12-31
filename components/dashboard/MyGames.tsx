import Link from 'next/link'
import { Ticket } from 'lucide-react'
import { ModalidadeLogo } from '@/components/ModalidadeLogo'
import { Badge } from '@/components/ui/badge'
import { Vazio } from '@/components/ui/pagina'
import type { MyGamesLot } from '@/types/dashboard'

/** Jogos registrados no WhatsApp de quem está logado. lotes null = a consulta falhou. */
export function MyGames({ lotes }: { lotes: MyGamesLot[] | null }) {
  if (!lotes) return <p className="text-sm text-erro">Não foi possível consultar seus jogos. Toque em Atualizar para tentar de novo.</p>
  if (!lotes.length) return <Vazio icone={Ticket} titulo="Nenhum jogo registrado no seu WhatsApp." />
  return (
    <ul className="space-y-4">
      {lotes.map(l => (
        <li key={l.receiptId} className="overflow-hidden rounded-lg border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 bg-slate-50 px-4 py-3">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
              <ModalidadeLogo modalidade={l.modality} className="text-lg" />Concurso {l.contestNumber}
            </p>
            <Link href={`/comprovante/${l.receiptId}`} className="inline-flex min-h-10 items-center text-sm font-medium text-principal hover:underline">Ver comprovante</Link>
          </div>
          <ul className="divide-y divide-slate-200">
            {l.games.map(j => (
              <li key={j.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium text-slate-900">{j.participant}</p>
                  <p className="mt-0.5 text-sm tabular-nums text-slate-600">{j.numbers}</p>
                </div>
                <Badge variant={j.paid ? 'success' : 'warning'} className="shrink-0">{j.paid ? 'Pago' : 'Pendente'}</Badge>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}
