// components/ModalidadeLogo.tsx — trevo e nome de cada loteria, em SVG (só para identificar a modalidade)
import { Poppins } from 'next/font/google'
import { corModalidade } from '@/lib/modalidades'
import { cn } from '@/lib/utils'

const poppins = Poppins({ weight: '800', subsets: ['latin'], display: 'swap' })

const LOGOS: Record<string, { nome: string; cor: string }> = {
  'Mega-Sena':  { nome: 'mega-sena',  cor: '#20966E' },
  'Lotofácil':  { nome: 'lotofácil',  cor: '#930089' },
  'Quina':      { nome: 'quina',      cor: '#290078' },
  'Dupla Sena': { nome: 'dupla sena', cor: '#AD102B' },
}

export function Trevo({ className }: { className?: string }) {
  return (
    <svg viewBox="-1 -1 46 46" fill="currentColor" className={className} aria-hidden>
      <path d="M21 21H9C-3 21 -2 7 7 7C7 -2 21 -3 21 9Z" />
      <path d="M23 21V9C23 -3 37 -2 37 7C46 7 47 21 35 21Z" opacity="0.48" />
      <path d="M21 23V35C21 47 7 46 7 37C-2 37 -3 23 9 23Z" opacity="0.48" />
      <path d="M23 23H35C47 23 46 37 37 37C37 46 23 47 23 35Z" />
    </svg>
  )
}

/** O tamanho segue o do texto (text-xl, text-2xl...). `clara`: em branco, para fundo colorido. */
export function ModalidadeLogo({ modalidade, clara, className }: { modalidade: string; clara?: boolean; className?: string }) {
  const logo = LOGOS[modalidade]
  return (
    <span
      className={cn('inline-flex items-center gap-[0.22em] whitespace-nowrap leading-none tracking-[-0.045em] [word-spacing:0.12em]', poppins.className, className)}
      style={{ color: clara ? '#fff' : logo?.cor ?? corModalidade(modalidade) }}
    >
      <Trevo className="h-[1.15em] w-[1.15em] shrink-0" />
      {logo?.nome ?? modalidade}
    </span>
  )
}
