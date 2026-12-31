'use client'

import type { CSSProperties } from 'react'
import { corModalidade, fundoModalidade } from '@/lib/modalidades'
import { cn } from '@/lib/utils'
import type { Modalidade } from '@/types'
import { MODALIDADE_CONFIG } from '@/types'

interface NumberPickerProps {
  modalidade: Modalidade
  quantidade: number
  selecionados: number[]
  onChange: (nums: number[]) => void
  desabilitado?: boolean
}

export function NumberPicker({ modalidade, quantidade, selecionados, onChange, desabilitado }: NumberPickerProps) {
  const config = MODALIDADE_CONFIG[modalidade]
  if (!config) return null

  function toggle(n: number) {
    if (selecionados.includes(n)) {
      onChange(selecionados.filter(x => x !== n))
    } else {
      if (selecionados.length >= quantidade) return
      onChange([...selecionados, n])
    }
  }

  // Até 25 dezenas (Lotofácil): 5 colunas, como no volante. As demais: 10, com menos colunas no celular.
  const cinco = config.max <= 25
  return (
    <div
      role="group"
      aria-label={`Dezenas da ${modalidade}`}
      className={cn('mx-auto grid gap-1.5 sm:gap-2', cinco ? 'max-w-[262px] grid-cols-5' : 'max-w-[532px] grid-cols-5 min-[360px]:grid-cols-6 min-[380px]:grid-cols-7 sm:grid-cols-10')}
      style={{ '--cor': corModalidade(modalidade), '--fundo': fundoModalidade(modalidade) } as CSSProperties}
    >
      {Array.from({ length: config.max }, (_, i) => i + 1).map(n => {
        const selected = selecionados.includes(n)
        const dezena = String(n).padStart(2, '0')
        return (
          <button
            key={n}
            type="button"
            onClick={() => toggle(n)}
            aria-pressed={selected}
            aria-label={`Dezena ${dezena}`}
            disabled={desabilitado || (!selected && selecionados.length >= quantidade)}
            className={cn(
              'aspect-square rounded-full border text-[15px] tabular-nums transition-colors duration-150 disabled:cursor-not-allowed',
              selected
                ? 'border-[var(--cor)] bg-[var(--cor)] font-bold text-white'
                : 'border-slate-300 bg-white font-semibold text-slate-700 enabled:hover:border-[var(--cor)] enabled:hover:bg-[var(--fundo)] disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400',
            )}
          >
            {dezena}
          </button>
        )
      })}
    </div>
  )
}
