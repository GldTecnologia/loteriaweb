// components/LotteryLogo.tsx — marca do Gestão de Apostas: volante inclinado, dezenas douradas e confirmação
import { Manrope } from 'next/font/google'
import { cn } from '@/lib/utils'

const manrope = Manrope({ weight: '800', subsets: ['latin'], display: 'swap' })

const DOURADO = '#FFB52E'
const MARINHO = '#082E57'

interface LotteryLogoProps {
  /** Lado do símbolo em px. Até 56 usa menos dezenas e sem números, que ficariam ilegíveis. */
  size?: number
  /** false = só o símbolo, para espaços reduzidos */
  showText?: boolean
  /** Cor do nome: "light" em fundo escuro, "dark" em fundo claro */
  variant?: 'light' | 'dark'
  /** Nome ao lado do símbolo, sem o traço (cabeçalho e menu) */
  horizontal?: boolean
  className?: string
  /** Tamanho por tela, quando `size` sozinho não basta */
  symbolClassName?: string
  textClassName?: string
  /** Elemento do nome ("h1" quando a marca é o título da tela) */
  as?: 'span' | 'h1'
}

const DETALHADO = { colunas: 4, linhas: 6, x: 11, y: 34, dx: 20, dy: 15, w: 16, h: 12, r: 2.5, escolhidas: [2, 7, 11, 14, 20, 21] }
const SIMPLES = { colunas: 3, linhas: 4, x: 10, y: 35, dx: 28, dy: 25, w: 23, h: 19, r: 5, escolhidas: [2, 4, 9, 10] }

function Simbolo({ size, className, rotulo }: { size: number; className?: string; rotulo?: string }) {
  const simples = size <= 56
  const g = simples ? SIMPLES : DETALHADO
  return (
    <svg
      viewBox="0 0 160 180" width={size} height={size} className={cn('shrink-0', className)}
      {...(rotulo ? { role: 'img', 'aria-label': rotulo } : { 'aria-hidden': true })}
    >
      <g transform="translate(25 15) rotate(-12 50 70)">
        <rect x="3" y="7" width="100" height="140" rx="12" fill="#001E3B" opacity="0.3" />
        <rect width="100" height="140" rx="12" fill="#fff" />
        <path d="M12 0H88Q100 0 100 12V24H0V12Q0 0 12 0" fill={DOURADO} />
        {Array.from({ length: g.colunas * g.linhas }, (_, i) => {
          const x = g.x + (i % g.colunas) * g.dx
          const y = g.y + Math.floor(i / g.colunas) * g.dy
          return (
            <g key={i}>
              <rect x={x} y={y} width={g.w} height={g.h} rx={g.r} fill={g.escolhidas.includes(i + 1) ? DOURADO : simples ? '#C9D9E8' : '#E1EAF3'} />
              {!simples && (
                <text x={x + 8} y={y + 9} fontSize="8" fontWeight="700" fontFamily="Arial, sans-serif" fill={MARINHO} textAnchor="middle">
                  {String(i + 1).padStart(2, '0')}
                </text>
              )}
            </g>
          )
        })}
        <circle cx="96" cy="121" r="25" fill={DOURADO} stroke="#0B4677" strokeWidth="4" />
        <path d="M84 121L93 130L108 112" fill="none" stroke={MARINHO} strokeWidth={simples ? 8 : 5} strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  )
}

export default function LotteryLogo({
  size = 160, showText = true, variant = 'light', horizontal = false, className, symbolClassName, textClassName, as: Nome = 'span',
}: LotteryLogoProps) {
  if (!showText) return <Simbolo size={size} className={cn(symbolClassName, className)} rotulo="Gestão de Apostas" />
  return (
    <div className={cn('flex min-w-0 items-center', horizontal ? 'gap-2.5' : 'flex-col text-center', className)}>
      <Simbolo size={size} className={symbolClassName} />
      <Nome
        className={cn('truncate leading-tight tracking-[-0.04em]', manrope.className, textClassName)}
        style={{ color: variant === 'light' ? '#fff' : MARINHO, fontSize: textClassName ? undefined : size * 0.19 }}
      >
        Gestão de Apostas
      </Nome>
      {!horizontal && <span className="mt-4 h-[3px] w-12 rounded-full bg-destaque" aria-hidden />}
    </div>
  )
}
