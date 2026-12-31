// components/ui/pagina.tsx — peças comuns das telas: cabeçalho, avisos, estados vazios e seletores
import type { ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Info, Loader2, type LucideIcon } from 'lucide-react'
import { FaClover } from 'react-icons/fa6'
import { corModalidade } from '@/lib/modalidades'
import { cn } from '@/lib/utils'

export function PageHeader({ icone: Icone, titulo, descricao, voltar, children }: {
  icone?: LucideIcon; titulo: string; descricao?: ReactNode; voltar?: ReactNode; children?: ReactNode
}) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="flex min-w-0 items-start gap-3">
        {voltar}
        {Icone && (
          <span className="hidden sm:grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-blue-800">
            <Icone className="h-5 w-5" aria-hidden />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{titulo}</h1>
          {descricao && <p className="mt-0.5 max-w-2xl text-sm text-slate-500">{descricao}</p>}
        </div>
      </div>
      {children && <div className="no-print flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </header>
  )
}

const AVISOS = {
  alerta:  { classe: 'border-amber-200 bg-amber-50 text-amber-900', icone: AlertTriangle, cor: 'text-amber-600' },
  sucesso: { classe: 'border-green-200 bg-green-50 text-green-900', icone: CheckCircle2,  cor: 'text-green-600' },
  info:    { classe: 'border-blue-200 bg-blue-50 text-blue-900',    icone: Info,          cor: 'text-blue-600' },
  neutro:  { classe: 'border-slate-200 bg-slate-100 text-slate-700', icone: Info,         cor: 'text-slate-500' },
}

export function Aviso({ tipo = 'alerta', titulo, icone, className, children }: {
  tipo?: keyof typeof AVISOS; titulo?: ReactNode; icone?: LucideIcon; className?: string; children?: ReactNode
}) {
  const a = AVISOS[tipo], Icone = icone ?? a.icone
  return (
    <div className={cn('flex gap-3 rounded-xl border p-3.5 text-sm', a.classe, className)}>
      <Icone className={cn('mt-0.5 h-4 w-4 shrink-0', a.cor)} aria-hidden />
      <div className="min-w-0 break-words">
        {titulo && <p className="font-semibold">{titulo}</p>}
        {children}
      </div>
    </div>
  )
}

export function Vazio({ icone: Icone, titulo, children, acao }: {
  icone: LucideIcon; titulo: string; children?: ReactNode; acao?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400">
        <Icone className="h-6 w-6" aria-hidden />
      </span>
      <p className="font-medium text-slate-800">{titulo}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-slate-500">{children}</p>}
      {acao && <div className="mt-5">{acao}</div>}
    </div>
  )
}

export function Carregando({ texto = 'Carregando' }: { texto?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2.5 py-16 text-sm text-slate-500">
      <Loader2 className="h-5 w-5 animate-spin text-blue-700" aria-hidden />
      {texto}
    </div>
  )
}

/** Escolha entre poucas opções, lado a lado. */
export function Segmentado<T extends string>({ opcoes, valor, onChange, rotulo, className }: {
  opcoes: readonly { valor: T; rotulo: ReactNode }[]; valor: T; onChange: (v: T) => void; rotulo: string; className?: string
}) {
  return (
    <div role="group" aria-label={rotulo} className={cn('flex gap-1 rounded-lg bg-slate-100 p-1', className)}>
      {opcoes.map(o => (
        <button
          key={o.valor}
          type="button"
          aria-pressed={valor === o.valor}
          onClick={() => onChange(o.valor)}
          className={cn(
            'flex min-h-9 flex-1 items-center justify-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
            valor === o.valor ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800',
          )}
        >
          {o.rotulo}
        </button>
      ))}
    </div>
  )
}

export function Interruptor({ ligado, onChange, rotulo, className }: {
  ligado: boolean; onChange: (v: boolean) => void; rotulo: string; className?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligado}
      onClick={() => onChange(!ligado)}
      className={cn('inline-flex h-10 shrink-0 items-center gap-2 text-sm font-medium text-slate-700', className)}
    >
      <span className={cn('relative h-6 w-10 rounded-full transition-colors', ligado ? 'bg-green-600' : 'bg-slate-300')}>
        <span className={cn('absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform', ligado && 'translate-x-4')} />
      </span>
      {rotulo}
    </button>
  )
}

/** Dias da semana (0 = domingo) em botões que cabem numa linha no celular. */
export function DiasSemana({ nomes, marcados, onAlternar }: {
  nomes: readonly string[]; marcados: ReadonlySet<number>; onAlternar: (dia: number) => void
}) {
  return (
    <div role="group" aria-label="Dias da semana" className="grid max-w-md grid-cols-7 gap-1.5">
      {nomes.map((d, i) => (
        <button
          key={i}
          type="button"
          aria-pressed={marcados.has(i)}
          onClick={() => onAlternar(i)}
          className={cn(
            'h-10 rounded-lg border text-sm font-medium transition-colors',
            marcados.has(i) ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50',
          )}
        >
          {d}
        </button>
      ))}
    </div>
  )
}

export function EtiquetaModalidade({ modalidade }: { modalidade: string }) {
  const cor = corModalidade(modalidade)
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold" style={{ background: `${cor}14`, color: cor }}>
      <FaClover className="h-3 w-3" aria-hidden />
      {modalidade}
    </span>
  )
}

/** Identificação do bolão: modalidade, concurso e situação. */
export function CabecalhoBolao({ modalidade, concurso, legenda, etiqueta, nivel: Titulo = 'h2' }: {
  modalidade: string; concurso: string | number; legenda?: ReactNode; etiqueta?: ReactNode; nivel?: 'h1' | 'h2'
}) {
  const cor = corModalidade(modalidade)
  return (
    <div className="flex items-center gap-3 px-4 py-4 sm:gap-4 sm:px-6" style={{ background: `${cor}0d` }}>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white sm:h-12 sm:w-12" style={{ background: cor }}>
        <FaClover className="h-6 w-6" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <Titulo className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">{modalidade}</Titulo>
          {etiqueta}
        </div>
        {legenda && <p className="text-sm text-slate-600">{legenda}</p>}
      </div>
      <div className="shrink-0 text-right">
        <p className="text-xs text-slate-500">Concurso</p>
        <p className="text-xl font-semibold tabular-nums tracking-tight sm:text-2xl" style={{ color: cor }}>{concurso}</p>
      </div>
    </div>
  )
}

/** Dados curtos em grade: rótulo em cima, valor embaixo. */
export function Dados({ itens, className }: { itens: { rotulo: string; valor: ReactNode }[]; className?: string }) {
  return (
    <dl className={cn('grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3', className)}>
      {itens.map(i => (
        <div key={i.rotulo} className="min-w-0">
          <dt className="text-xs text-slate-500">{i.rotulo}</dt>
          <dd className="mt-0.5 break-words text-sm font-semibold tabular-nums text-slate-900">{i.valor}</dd>
        </div>
      ))}
    </dl>
  )
}
