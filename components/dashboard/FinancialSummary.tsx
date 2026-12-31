import Link from 'next/link'
import { formatBRL } from '@/lib/utils'
import type { FinancialSummary as Resumo } from '@/types/dashboard'

export function FinancialSummary({ resumo: r }: { resumo?: Resumo }) {
  if (!r) return <p className="text-sm text-erro">Não foi possível consultar os pagamentos deste bolão.</p>
  const pct = r.receiptPercentage.toLocaleString('pt-BR')
  const valores = [
    { rotulo: 'Previsto', valor: r.expectedAmount, cor: 'text-slate-900' },
    { rotulo: 'Recebido', valor: r.receivedAmount, cor: 'text-sucesso' },
    { rotulo: 'Pendente', valor: r.pendingAmount, cor: r.pendingAmount > 0 ? 'text-amber-800' : 'text-slate-900' },
  ]
  return (
    <div className="space-y-5">
      <dl className="grid gap-x-4 gap-y-3 sm:flex sm:flex-wrap sm:justify-between">
        {valores.map(v => (
          <div key={v.rotulo} className="flex items-baseline justify-between gap-3 sm:block">
            <dt className="text-sm text-slate-500">{v.rotulo}</dt>
            <dd className={`font-titulo text-xl font-extrabold tabular-nums tracking-tight sm:mt-0.5 ${v.cor}`}>{formatBRL(v.valor)}</dd>
          </div>
        ))}
      </dl>
      <div>
        <div className="mb-1.5 flex justify-between text-sm"><span className="text-slate-600">Recebimento</span><span className="font-semibold tabular-nums">{pct}%</span></div>
        <div role="progressbar" aria-label="Percentual recebido" aria-valuemin={0} aria-valuemax={100} aria-valuenow={r.receiptPercentage}
          className={`h-2.5 overflow-hidden rounded-full ${r.expectedAmount > 0 ? 'bg-amber-300' : 'bg-slate-200'}`}>
          <div className="h-full bg-sucesso" style={{ width: `${r.receiptPercentage}%` }} />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-sm text-slate-600">
        <p><strong className="text-slate-900">{r.confirmedParticipants}</strong> com pagamento confirmado, <strong className="text-slate-900">{r.pendingParticipants}</strong> com pagamento pendente</p>
        <Link href="/relatorios" className="font-medium text-principal hover:underline">Ver pagamentos</Link>
      </div>
    </div>
  )
}
