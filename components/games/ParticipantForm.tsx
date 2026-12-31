import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { CheckCircle, Phone, QrCode, UserRound, XCircle } from 'lucide-react'
import { CARTAO } from '@/components/dashboard/Painel'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/** valido: undefined = ainda não preenchido */
function Campo({ rotulo, valido, erro, ajuda, className, ...input }: InputHTMLAttributes<HTMLInputElement> & {
  rotulo: ReactNode; valido?: boolean; erro?: string; ajuda?: string
}) {
  const id = useId()
  const nota = valido === false && erro ? erro : ajuda
  return (
    <div className={cn('min-w-0', className)}>
      <Label htmlFor={id} className="flex min-h-5 items-center gap-1.5 text-[13px]">{rotulo}</Label>
      <div className="relative mt-1">
        <Input
          id={id}
          aria-invalid={valido === false || undefined}
          aria-describedby={nota ? `${id}-nota` : undefined}
          {...input}
          className={cn('h-11 sm:h-[42px]', input.readOnly && 'cursor-not-allowed bg-slate-50 text-slate-500',
            valido !== undefined && 'pr-9', valido === true && 'border-sucesso', valido === false && 'border-erro')}
        />
        {valido !== undefined && (
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" aria-hidden>
            {valido ? <CheckCircle className="h-4 w-4 text-sucesso" /> : <XCircle className="h-4 w-4 text-erro" />}
          </span>
        )}
      </div>
      {nota && <p id={`${id}-nota`} className={cn('mt-1 text-xs', nota === erro ? 'text-erro' : 'text-slate-500')}>{nota}</p>}
    </div>
  )
}

interface Validacao { valido: boolean; erro?: string }

export function ParticipantForm({ nome, onNome, validaNome, sequencia, pix, onPix, validaPix, tipoPix, telefone, onTelefone, telefoneValido, telefoneConfirmado, desabilitado }: {
  nome: string; onNome: (v: string) => void; validaNome: Validacao
  sequencia: string
  pix: string; onPix: (v: string) => void; validaPix: Validacao; tipoPix: string | null
  telefone: string; onTelefone: (v: string) => void; telefoneValido: boolean; telefoneConfirmado: boolean
  desabilitado: boolean
}) {
  return (
    <section aria-labelledby="titulo-participante" className={cn(CARTAO, 'p-4 sm:p-5')}>
      <h2 id="titulo-participante" className="mb-3 flex items-center gap-2 font-titulo text-base font-bold text-slate-900 sm:text-[17px]">
        <UserRound className="h-5 w-5 text-principal" aria-hidden />Dados do participante
      </h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <Campo
          className="sm:col-span-9" rotulo="Participante *" placeholder="Nome e sobrenome" autoComplete="off"
          value={nome} onChange={e => onNome(e.target.value.toUpperCase())} disabled={desabilitado}
          valido={nome.trim() ? validaNome.valido : undefined} erro={validaNome.erro}
        />
        <Campo className="sm:col-span-3" rotulo="Sequência automática" value={sequencia} readOnly />
        <Campo
          className="sm:col-span-6"
          rotulo={<>
            <QrCode className="h-3.5 w-3.5 text-slate-400" aria-hidden />Chave PIX do participante *
            {pix.trim() && tipoPix && <span className="rounded bg-[#EAF4FC] px-1.5 py-0.5 text-xs text-principal">{tipoPix}</span>}
          </>}
          placeholder="CPF, CNPJ, e-mail, telefone ou aleatória" autoComplete="off"
          value={pix} onChange={e => onPix(e.target.value)} disabled={desabilitado}
          valido={pix.trim() ? validaPix.valido : undefined} erro={validaPix.erro}
        />
        <Campo
          className="sm:col-span-6"
          rotulo={<><Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden />WhatsApp *</>}
          type="tel" inputMode="numeric" placeholder="DDD + número (ex: 11999999999)"
          value={telefone} readOnly={telefoneConfirmado} disabled={desabilitado}
          onChange={e => onTelefone(e.target.value.replace(/[^\d()+\s-]/g, ''))}
          valido={telefone.trim() ? telefoneValido : undefined}
          ajuda={telefoneConfirmado
            ? 'Número confirmado no login, usado para confirmação do pagamento via WhatsApp.'
            : 'Número utilizado para confirmação do pagamento via WhatsApp.'}
        />
      </div>
    </section>
  )
}
