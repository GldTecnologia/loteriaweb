'use client'

import { useEffect, useRef, useState } from 'react'
import { Play, FastForward, RotateCcw, Check } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Globo, FISICA, type FaseGlobo } from '@/lib/simulador/globo'
import { ALTURA, LARGURA, COR_BOLA, corTexto, criarSprites, desenhar } from '@/lib/simulador/desenho'
import { cn, pad2 } from '@/lib/utils'
import type { Modalidade } from '@/types'

interface Props {
  aberto: boolean
  onFechar: () => void
  modalidade: Modalidade
  dezenas: number
  cor: string
  onUsar: (numeros: number[]) => void
}

const VELOCIDADES = [{ v: 1, rotulo: 'Tempo real' }, { v: 4, rotulo: '4× mais rápido' }]
const DESACELERA = 3   // segundos em que o globo segue ligado, até a última bola parar no recipiente

/** Gera os números do jogo com um sorteio simulado no globo da modalidade do bolão. */
export function SorteioGlobo({ aberto, onFechar, ...resto }: Props) {
  return (
    <Dialog open={aberto} onOpenChange={v => { if (!v) onFechar() }}>
      <DialogContent className="max-w-xl p-4 sm:p-6">
        <DialogHeader className="mb-3 pr-8">
          <DialogTitle>Sortear no globo</DialogTitle>
          <DialogDescription>
            {resto.modalidade}: {resto.dezenas} números. É uma simulação e não aumenta a chance de ganhar.
          </DialogDescription>
        </DialogHeader>
        <Sorteio {...resto} />
      </DialogContent>
    </Dialog>
  )
}

interface Quadro { fase: FaseGlobo; resultado: number[]; faltam: number }

function lerQuadro(g: Globo): Quadro {
  return { fase: g.fase, resultado: [...g.resultado], faltam: Math.ceil(g.faltam) }
}

function Sorteio({ modalidade, dezenas, cor, onUsar }: Omit<Props, 'aberto' | 'onFechar'>) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const globoRef = useRef<Globo | null>(null)
  const velocidadeRef = useRef(1)
  const [velocidade, setVelocidade] = useState(1)
  const [quadro, setQuadro] = useState<Quadro>({ fase: 'pronto', resultado: [], faltam: 0 })

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = LARGURA * dpr
    canvas.height = ALTURA * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    globoRef.current = new Globo(modalidade, dezenas)
    const sprites = criarSprites(globoRef.current.bolas.length)
    let anterior = performance.now(), credito = 0, chave = '', raf = 0

    const tique = (agora: number) => {
      const g = globoRef.current!
      credito += Math.min(0.1, Math.max(0, agora - anterior) / 1000) * velocidadeRef.current / FISICA.dt
      anterior = agora
      while (credito >= 1) {
        credito--
        if (!terminou(g)) g.passo()
      }
      desenhar(ctx, g, sprites, cor)
      const q = lerQuadro(g)
      const nova = `${q.fase}|${q.resultado.length}|${q.faltam}`
      if (nova !== chave) { chave = nova; setQuadro(q) }
      raf = requestAnimationFrame(tique)
    }
    raf = requestAnimationFrame(tique)
    return () => cancelAnimationFrame(raf)
  }, [modalidade, dezenas, cor])

  function sortear() {
    const g = new Globo(modalidade, dezenas)
    g.acionar()
    globoRef.current = g
  }

  function pular() {
    const g = globoRef.current
    if (!g) return
    if (!g.acionado) g.acionar()
    while (!terminou(g)) g.passo()
  }

  const { fase, resultado, faltam } = quadro
  const rodando = fase !== 'pronto' && fase !== 'concluido'
  const situacao = {
    pronto: 'Bolas nos repositórios, em sequência',
    carregando: 'Bolas entrando no globo',
    embaralhando: `Embaralhando, primeira bola em ${faltam} s`,
    extraindo: faltam > 0 ? `${resultado.length + 1}ª bola em ${faltam} s` : `Saída aberta para a ${resultado.length + 1}ª bola`,
    concluido: 'Sorteio concluído',
  }[fase]

  return (
    <div className="space-y-3">
      <canvas
        ref={canvasRef}
        width={LARGURA}
        height={ALTURA}
        role="img"
        aria-label={`Globo simulado da ${modalidade}`}
        className="block mx-auto w-auto max-w-full rounded-xl"
        style={{ aspectRatio: `${LARGURA} / ${ALTURA}`, maxHeight: '46vh' }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="font-medium text-gray-700 tabular-nums">{situacao}</span>
        <div className="flex rounded-lg border border-gray-300 overflow-hidden" role="group" aria-label="Velocidade">
          {VELOCIDADES.map(({ v, rotulo }) => (
            <button
              key={v}
              type="button"
              aria-pressed={velocidade === v}
              onClick={() => { velocidadeRef.current = v; setVelocidade(v) }}
              className={cn('px-2.5 py-1.5 text-xs font-semibold', velocidade === v ? 'bg-gray-800 text-white' : 'bg-white text-gray-600 hover:bg-gray-50')}
            >
              {rotulo}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-1.5 min-h-9" aria-live="polite" aria-label="Números na ordem de saída">
        {Array.from({ length: dezenas }, (_, i) => {
          const n = resultado[i]
          return (
            <span
              key={i}
              className={cn('w-9 h-9 rounded-full grid place-items-center text-sm font-bold tabular-nums border', n ? 'border-black/20' : 'border-dashed border-gray-300')}
              style={n ? { background: COR_BOLA[n % 10], color: corTexto(n) } : undefined}
            >
              {n ? pad2(n) : ''}
            </span>
          )
        })}
      </div>

      <div className="flex flex-wrap gap-2">
        {fase === 'pronto' && (
          <Button type="button" className="flex-1 text-white hover:opacity-90" style={{ background: cor }} onClick={sortear}>
            <Play className="h-4 w-4" />Acionar o globo
          </Button>
        )}
        {(fase === 'pronto' || rodando) && (
          <Button type="button" variant="outline" className={rodando ? 'flex-1' : ''} onClick={pular}>
            <FastForward className="h-4 w-4" />Ir direto ao resultado
          </Button>
        )}
        {fase === 'concluido' && (<>
          <Button type="button" variant="outline" onClick={sortear}>
            <RotateCcw className="h-4 w-4" />Sortear de novo
          </Button>
          <Button type="button" variant="success" className="flex-1" onClick={() => onUsar([...resultado].sort((a, b) => a - b))}>
            <Check className="h-4 w-4" />Usar estes números
          </Button>
        </>)}
      </div>
    </div>
  )
}

function terminou(g: Globo): boolean {
  if (!g.concluido) return false
  const ultima = g.bolas.find(b => b.n === g.resultado[g.resultado.length - 1])
  return !!ultima && g.tempo - ultima.saiuEm >= DESACELERA
}
