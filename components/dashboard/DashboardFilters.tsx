import { cn } from '@/lib/utils'
import type { DashboardFilters as Filtros, PoolOption } from '@/types/dashboard'

const SITUACOES: { valor: Filtros['status']; rotulo: string }[] = [
  { valor: 'ativos', rotulo: 'Todos os bolões ativos' },
  { valor: 'encerrado', rotulo: 'Encerrados' },
  { valor: 'sorteado', rotulo: 'Sorteados' },
  { valor: 'todos', rotulo: 'Todas as situações' },
]

function Seletor({ rotulo, valor, onChange, opcoes }: {
  rotulo: string; valor: string; onChange: (v: string) => void; opcoes: { valor: string; rotulo: string }[]
}) {
  return (
    <label className="min-w-0">
      <span className="mb-1 block text-xs font-medium text-slate-500">{rotulo}</span>
      <select
        value={valor}
        onChange={e => onChange(e.target.value)}
        className="h-11 w-full truncate rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 transition-colors hover:border-slate-300 sm:h-10 min-w-0"
      >
        {opcoes.map(o => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
      </select>
    </label>
  )
}

const unicos = (v: string[]) => [...new Set(v)]

export function DashboardFilters({ filtros, onChange, opcoes, comSituacao }: {
  filtros: Filtros; onChange: (f: Filtros) => void; opcoes: PoolOption[]; comSituacao: boolean
}) {
  const naSituacao = opcoes.filter(o => filtros.status === 'todos' || o.status === (filtros.status === 'ativos' ? 'aberto' : filtros.status))
  const naModalidade = naSituacao.filter(o => !filtros.modality || o.modality === filtros.modality)
  const noConcurso = naModalidade.filter(o => !filtros.contest || o.contest === filtros.contest)
  const lista = (todos: string, valores: string[]) => [{ valor: '', rotulo: todos }, ...unicos(valores).map(v => ({ valor: v, rotulo: v }))]

  // Trocar um filtro limpa os que dependem dele, para nunca combinar opções que não existem
  return (
    <div className={cn('grid grid-cols-2 gap-2 sm:gap-3', comSituacao ? 'sm:grid-cols-[1fr_1fr_1fr_1.35fr] xl:w-[760px]' : 'sm:grid-cols-3 xl:w-[560px]')}>
      <Seletor rotulo="Modalidade" valor={filtros.modality} opcoes={lista('Todas', naSituacao.map(o => o.modality))}
        onChange={modality => onChange({ ...filtros, modality, contest: '', poolId: '' })} />
      <Seletor rotulo="Concurso" valor={filtros.contest} opcoes={lista('Todos', naModalidade.map(o => o.contest))}
        onChange={contest => onChange({ ...filtros, contest, poolId: '' })} />
      <Seletor rotulo="Bolão" valor={filtros.poolId} opcoes={[{ valor: '', rotulo: 'Todos' }, ...noConcurso.map(o => ({ valor: String(o.id), rotulo: o.name }))]}
        onChange={poolId => onChange({ ...filtros, poolId })} />
      {comSituacao && <Seletor rotulo="Situação" valor={filtros.status} opcoes={SITUACOES}
        onChange={s => onChange({ status: s as Filtros['status'], modality: '', contest: '', poolId: '' })} />}
    </div>
  )
}
