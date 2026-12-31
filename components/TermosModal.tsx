'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { AlertCircle, ArrowLeft, BookOpen, CheckCircle2, ChevronsDown, CircleCheck, FileCheck, Info, LoaderCircle, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'

interface TermosModalProps {
  aberto: boolean
  onAceitar: () => void | Promise<void>
  onRecusar: () => void
}

const ITENS = [
  'O prêmio líquido eventualmente obtido será dividido proporcionalmente entre todas as cotas participantes do grupo, conforme as regras definidas pelo organizador;',
  'O sistema atua exclusivamente como ferramenta de gerenciamento das apostas e cotas;',
  'É responsabilidade dos participantes conferir seus dados, cotas e apostas registradas antes da confirmação;',
  'O comprovante oficial da aposta emitido pela Caixa é o único documento válido para fins de premiação;',
  'O comprovante de participação emitido por este sistema deve ser guardado pelo participante, pois servirá como evidência de sua participação no bolão e da quantidade de cotas adquiridas;',
  'A participação no bolão somente será efetivada após a confirmação do pagamento, realizada por meio do assistente automatizado ou pelo organizador responsável;',
  'A participação no bolão somente será efetivada após a identificação e a confirmação do pagamento pelo sistema.',
  'A conferência dos resultados será realizada de forma automatizada com base nas informações disponibilizadas pelos serviços oficiais da Caixa Loterias e o resultado será compartilhado no grupo oficial de WhatsApp do bolão, permitindo que todos os participantes acompanhem a apuração;',
  'Em situações de indisponibilidade, instabilidade, atraso na divulgação dos resultados ou falhas técnicas nos serviços oficiais da Caixa Loterias, a conferência automática poderá sofrer atrasos ou não ser realizada temporariamente, sem prejuízo da validade das apostas registradas;',
  'Em caso de divergência, prevalecerão sempre as informações constantes no comprovante oficial da aposta emitido pela Caixa, nos registros do bolão e nos comprovantes de pagamento apresentados.',
]

/** Percentual real da rolagem. `leu` continua verdadeiro mesmo que a pessoa volte ao início. */
function useLeitura() {
  const areaRef = useRef<HTMLDivElement>(null)
  const [progresso, setProgresso] = useState(0)
  const [leu, setLeu] = useState(false)

  const medir = useCallback(() => {
    const el = areaRef.current
    if (!el || !el.clientHeight) return
    const total = el.scrollHeight - el.clientHeight
    const fim = total - el.scrollTop <= 4   // também cobre o documento inteiro visível
    setProgresso(fim ? 100 : Math.min(99, Math.max(0, Math.floor((el.scrollTop / total) * 100))))
    if (fim) setLeu(true)
  }, [])

  // Recalcula quando a janela ou o texto mudam de tamanho (girar o celular, fonte carregada)
  useEffect(() => {
    const el = areaRef.current
    if (!el) return
    const obs = new ResizeObserver(medir)
    obs.observe(el)
    if (el.firstElementChild) obs.observe(el.firstElementChild)
    return () => obs.disconnect()
  }, [medir])

  return { areaRef, progresso: leu ? 100 : progresso, leu, medir }
}

function Documento() {
  return (
    <div className="space-y-5">
      <section className="rounded-[10px] border border-slate-200 bg-slate-100 p-4">
        <h3 className="mb-1.5 flex items-center gap-2 font-titulo text-base font-bold text-slate-900">
          <Info className="h-5 w-5 shrink-0 text-principal" aria-hidden />Organização independente
        </h3>
        <p>
          Este bolão é organizado de forma independente e{' '}
          <strong>não possui vínculo, parceria, patrocínio ou administração com a Caixa Loterias</strong>{' '}
          ou qualquer outra entidade responsável pelas loterias oficiais.
        </p>
      </section>
      <p>
        As apostas registradas neste sistema possuem caráter exclusivamente organizacional entre os
        participantes do grupo. A propriedade das apostas e o recebimento de eventuais prêmios estão
        vinculados ao comprovante oficial emitido pela lotérica ou pelos canais oficiais da Caixa.
      </p>
      <section className="space-y-4">
        <h3 className="font-titulo text-base font-bold text-slate-900">Condições de participação</h3>
        <p className="font-semibold text-slate-900">Ao participar deste bolão, você declara estar ciente de que:</p>
        <ol className="space-y-4">
          {ITENS.map((item, i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#EAF4FC] text-[13px] font-semibold tabular-nums text-principal">
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="min-w-0 flex-1">{item}</span>
            </li>
          ))}
        </ol>
      </section>
      <p className="font-semibold text-slate-900">
        Ao prosseguir, você confirma que leu, compreendeu e concorda com as regras de participação
        deste bolão.
      </p>
    </div>
  )
}

/** Montado a cada abertura: leitura e ciência sempre começam do zero. */
function Conteudo({ onAceitar, onRecusar, enviando, setEnviando }: Omit<TermosModalProps, 'aberto'> & {
  enviando: boolean; setEnviando: (v: boolean) => void
}) {
  const { areaRef, progresso, leu, medir } = useLeitura()
  const [ciente, setCiente] = useState(false)
  const [erro, setErro] = useState(false)
  const enviandoRef = useRef(false)

  async function aceitar() {
    if (!leu || !ciente || enviandoRef.current) return
    enviandoRef.current = true
    setEnviando(true)
    setErro(false)
    try {
      await onAceitar()
    } catch {
      setErro(true)
    } finally {
      enviandoRef.current = false
      setEnviando(false)
    }
  }

  const botao = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors duration-150 disabled:cursor-not-allowed'

  return (
    <>
      <header className="flex shrink-0 items-center gap-3 border-b-[3px] border-destaque bg-[linear-gradient(110deg,#06254B_0%,#075E9F_100%)] p-4 text-white sm:gap-4 sm:p-6">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/10 text-destaque"><FileCheck className="h-[26px] w-[26px]" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <Dialog.Title className="font-titulo text-xl font-bold leading-tight sm:text-[22px]">Termos e condições</Dialog.Title>
          <Dialog.Description className="mt-0.5 text-[13px] text-blue-100">Participação em bolões</Dialog.Description>
        </div>
        <ShieldCheck className="h-6 w-6 shrink-0 text-destaque" aria-hidden />
      </header>

      <div className="shrink-0 border-b border-slate-200 px-4 py-3 sm:px-6">
        <div className={cn('mb-2 flex items-center justify-between gap-3 text-xs font-medium', leu ? 'text-sucesso' : 'text-slate-500')}>
          <span className="flex items-center gap-1.5">
            {leu ? <CircleCheck className="h-4 w-4" aria-hidden /> : <BookOpen className="h-4 w-4" aria-hidden />}
            {leu ? 'Leitura concluída' : 'Leitura obrigatória'}
          </span>
          <span className="tabular-nums">{progresso}% concluído</span>
        </div>
        <div role="progressbar" aria-label="Progresso da leitura dos termos" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progresso}
          className="h-1 overflow-hidden rounded-full bg-slate-200">
          <div className={cn('h-full rounded-full transition-[width] duration-150', leu ? 'bg-sucesso' : 'bg-principal')} style={{ width: `${progresso}%` }} />
        </div>
      </div>

      <div
        ref={areaRef}
        onScroll={medir}
        tabIndex={0}
        role="region"
        aria-label="Texto dos termos"
        data-termos
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 text-sm leading-[1.7] text-slate-700 [scrollbar-color:#CBD5E1_transparent] [scrollbar-width:thin] focus-visible:-outline-offset-2 sm:p-6 sm:text-[15px] sm:leading-[1.7]"
      >
        <Documento />
      </div>

      {leu ? (
        <p className="flex min-h-9 shrink-0 items-center justify-center gap-1.5 border-t border-slate-200 px-4 py-1.5 text-center text-xs font-medium text-sucesso">
          <CircleCheck className="h-4 w-4 shrink-0" aria-hidden />Leitura concluída. Confirme sua ciência para continuar.
        </p>
      ) : (
        <button
          type="button"
          onClick={() => areaRef.current?.scrollBy({ top: areaRef.current.clientHeight * 0.8, behavior: 'smooth' })}
          className="flex min-h-9 shrink-0 items-center justify-center gap-1.5 border-t border-slate-200 px-4 py-1.5 text-center text-xs text-slate-500 transition-colors hover:text-slate-800 focus-visible:-outline-offset-2"
        >
          <ChevronsDown className="h-4 w-4 shrink-0" aria-hidden />Continue a leitura para habilitar o aceite.
        </button>
      )}
      <p role="status" className="sr-only">{leu ? 'Leitura concluída. A confirmação de ciência está disponível.' : ''}</p>

      <footer className="shrink-0 space-y-3 border-t border-slate-200 bg-slate-50 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 sm:space-y-4 sm:px-6 sm:py-5">
        <label className={cn('flex min-h-11 items-center gap-2.5 text-sm sm:min-h-0', leu && !enviando ? 'cursor-pointer text-slate-700' : 'cursor-not-allowed text-slate-500')}>
          <input
            type="checkbox"
            checked={ciente}
            disabled={!leu || enviando}
            onChange={e => setCiente(e.target.checked)}
            className="h-5 w-5 shrink-0 cursor-[inherit] rounded accent-principal"
          />
          Declaro que li e concordo com os termos de participação.
        </label>
        {erro && (
          <p role="alert" className="flex items-start gap-2 text-sm text-erro">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />Não foi possível confirmar o aceite. Tente novamente.
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
          <button type="button" onClick={onRecusar} disabled={enviando}
            className={cn(botao, 'border border-slate-300 bg-white px-5 text-slate-600 enabled:hover:border-slate-400 enabled:hover:bg-slate-100')}>
            <ArrowLeft className="h-4 w-4" aria-hidden />Recusar e voltar
          </button>
          <button type="button" onClick={aceitar} disabled={!leu || !ciente || enviando}
            className={cn(botao, 'bg-principal px-6 text-white hover:bg-[#064D83] disabled:bg-slate-300 disabled:text-slate-600')}>
            {enviando ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <CheckCircle2 className="h-4 w-4" aria-hidden />}
            {enviando ? 'Registrando aceite...' : 'Aceitar e continuar'}
          </button>
        </div>
      </footer>
    </>
  )
}

/** Aceite obrigatório antes de incluir jogos. Clicar fora não fecha; Esc equivale a recusar. */
export function TermosModal({ aberto, onAceitar, onRecusar }: TermosModalProps) {
  const [enviando, setEnviando] = useState(false)
  return (
    <Dialog.Root open={aberto}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-[4px] data-[state=closed]:animate-[termos-sai_150ms_ease-in] data-[state=open]:animate-[fade-in-0_200ms_ease-out]" />
        <Dialog.Content
          aria-modal="true"
          onOpenAutoFocus={e => { e.preventDefault(); (e.currentTarget as HTMLElement).querySelector<HTMLElement>('[data-termos]')?.focus() }}
          onPointerDownOutside={e => e.preventDefault()}
          onInteractOutside={e => e.preventDefault()}
          onEscapeKeyDown={e => { e.preventDefault(); if (!enviando) onRecusar() }}
          className="fixed left-1/2 top-1/2 z-50 flex max-h-[94dvh] w-[calc(100vw-24px)] max-w-[800px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl bg-white shadow-[0_24px_64px_rgba(15,23,42,0.2),0_8px_24px_rgba(15,23,42,0.1)] outline-none data-[state=closed]:animate-[termos-sai_150ms_ease-in] data-[state=open]:animate-[termos-entra_200ms_ease-out] sm:max-h-[90dvh] sm:w-[95vw] sm:rounded-2xl"
        >
          <Conteudo onAceitar={onAceitar} onRecusar={onRecusar} enviando={enviando} setEnviando={setEnviando} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
