// lib/simulador/desenho.ts — desenha o globo em canvas 2D (projeção em perspectiva, vista de frente)
import { FISICA, type Bola, type Globo } from './globo'

export const LARGURA = 600
export const ALTURA = 740

const CX = 300, CY = 436, K = 520                 // centro do globo e pixels por metro
const R = FISICA.raioGlobo, RB = FISICA.raioBola
const TRILHO_1 = 646, TRILHO_2 = 700, PASSO = 27
const BASE_VISTA = 738                           // a câmera aproxima a partir da base do quadro

/** Metade da largura do recipiente, conforme a quantidade de bolas. */
const meiaLargura = (dezenas: number) => Math.max(150, (dezenas - 1) * PASSO / 2 + 20)

/** Aproximação máxima que ainda mostra o globo e o recipiente inteiros. */
export const zoomMaximo = (dezenas: number) => Math.min(ALTURA / 470, LARGURA / (2 * meiaLargura(dezenas) + 24))

// Cor pela terminação do número, como a CAIXA descreve nas regras dos sorteios
export const COR_BOLA = ['#f3f3ef', '#d3202b', '#f6c915', '#1c9648', '#7a4a2b', '#1f5fc4', '#f17fb1', '#1f2023', '#8d949c', '#f0801c']
const ESCURO = '#14171c'
export const corTexto = (n: number) => [0, 2, 6, 8, 9].includes(n % 10) ? ESCURO : '#ffffff'

function novoCanvas(lado: number, pintar: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const el = document.createElement('canvas')
  el.width = el.height = lado
  pintar(el.getContext('2d')!)
  return el
}

export interface Sprites { numeros: HTMLCanvasElement[]; brilho: HTMLCanvasElement }

export function criarSprites(total: number): Sprites {
  return {
    numeros: Array.from({ length: total + 1 }, (_, n) => novoCanvas(64, c => {
      c.fillStyle = corTexto(n)
      c.font = '800 42px system-ui, sans-serif'
      c.textAlign = 'center'; c.textBaseline = 'middle'
      c.fillText(String(n).padStart(2, '0'), 32, 31)
      c.fillRect(14, 51, 36, 4)                    // traço que mostra o lado de baixo (06 × 90)
    })),
    brilho: novoCanvas(96, c => {
      const g = c.createRadialGradient(34, 28, 2, 48, 48, 48)
      g.addColorStop(0, 'rgba(255,255,255,.75)'); g.addColorStop(.22, 'rgba(255,255,255,.18)')
      g.addColorStop(.6, 'rgba(0,0,0,.04)'); g.addColorStop(1, 'rgba(0,0,0,.55)')
      c.fillStyle = g; c.beginPath(); c.arc(48, 48, 48, 0, Math.PI * 2); c.fill()
    }),
  }
}

function projetar(x: number, y: number, z: number): [number, number, number] {
  const s = 1 / (1 + y / R * 0.22)
  return [CX + x * K * s, CY - z * K * s, s]
}

// Seis números impressos na bola: [direção, eixo horizontal, eixo vertical], com h × v = direção
const FACES: [number[], number[], number[]][] = [
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 1, 0], [-1, 0, 0], [0, 0, 1]],
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [1, 0, 0], [0, -1, 0]],
]

function esfera(c: CanvasRenderingContext2D, sp: Sprites, n: number, px: number, py: number, r: number, m: number[]) {
  c.fillStyle = COR_BOLA[n % 10]
  c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill()
  for (const [d, h, v] of FACES) {
    if (m[3] * d[0] + m[4] * d[1] + m[5] * d[2] > -0.2) continue       // face virada para trás
    const eixo = (e: number[]) => [m[0] * e[0] + m[1] * e[1] + m[2] * e[2], m[6] * e[0] + m[7] * e[1] + m[8] * e[2]]
    const [dx, dz] = eixo(d), [hx, hz] = eixo(h), [vx, vz] = eixo(v)
    c.save()
    c.transform(hx, -hz, -vx, vz, px + dx * r * 0.92, py - dz * r * 0.92)
    c.drawImage(sp.numeros[n], -r * 0.62, -r * 0.62, r * 1.24, r * 1.24)
    c.restore()
  }
  c.drawImage(sp.brilho, px - r, py - r, r * 2, r * 2)
}

const bolaNoGlobo = (c: CanvasRenderingContext2D, sp: Sprites, b: Bola) => {
  const [x, y, s] = projetar(b.x, b.y, b.z)
  esfera(c, sp, b.n, x, y, RB * K * s, b.m)
}

/** Caminho da bola depois de sair: tubo → rampa → recipiente, na ordem de extração. */
function caminhoFora(t: number, destino: number, fimRampa: number): { x: number; y: number; giro: number } {
  const r = RB * K, y0 = CY + (R + RB) * K, y1 = TRILHO_1 - r, y2 = TRILHO_2 - r
  if (t < 0.18) return { x: CX, y: y0 + (y1 - y0) * (t / 0.18) ** 2, giro: 0 }
  t -= 0.18
  const rampa = fimRampa - CX, tRampa = 0.8
  if (t < tRampa) {
    const d = rampa * (t / tRampa) ** 1.5
    return { x: CX + d, y: y1 + 10 * d / rampa, giro: d / r }
  }
  t -= tRampa
  if (t < 0.15) return { x: fimRampa + 12 * t / 0.15, y: y1 + 10 + (y2 - y1 - 10) * (t / 0.15) ** 2, giro: rampa / r }
  t -= 0.15
  const x = Math.max(destino, fimRampa + 12 - 380 * t)
  return { x, y: y2, giro: (x - destino) / r }     // termina com o número em pé
}

/** Pás de acrílico de um conjunto, com a ponta acompanhando a curva do globo. */
function pas(c: CanvasRenderingContext2D, g: Globo, conjunto: 1 | -1) {
  const { paInicio, paLargura, paFolga, pas: n } = FISICA
  for (let i = 0; i < n; i++) {
    const a = g.anguloPas(conjunto) + i * 2 * Math.PI / n, co = Math.cos(a), si = Math.sin(a)
    c.beginPath()
    c.moveTo(...ponto(paInicio, 0.006))
    for (let k = 0; k <= 6; k++) {
      const y = 0.006 + (paLargura - 0.006) * k / 6
      c.lineTo(...ponto(Math.sqrt(R * R - y * y) - paFolga, y))
    }
    c.lineTo(...ponto(paInicio, paLargura))
    c.closePath()
    c.fillStyle = 'rgba(205,232,250,.30)'; c.fill()
    c.strokeStyle = 'rgba(225,243,255,.75)'; c.lineWidth = 2; c.stroke()

    function ponto(d: number, y: number): [number, number] {
      const [px, py] = projetar(d * co, -conjunto * y, d * si)
      return [px, py]
    }
  }
}

export function desenhar(c: CanvasRenderingContext2D, g: Globo, sp: Sprites, cor: string, zoom = 1) {
  const RP = R * K
  const parede = CX + meiaLargura(g.dezenas), fimRampa = parede - 28
  // Fundo de estúdio
  const fundo = c.createRadialGradient(CX, CY - 40, 40, CX, CY, 560)
  fundo.addColorStop(0, '#27405f'); fundo.addColorStop(.55, '#13233a'); fundo.addColorStop(1, '#0a1424')
  c.fillStyle = fundo; c.fillRect(0, 0, LARGURA, ALTURA)

  c.save()
  c.translate(CX, BASE_VISTA); c.scale(zoom, zoom); c.translate(-CX, -BASE_VISTA)

  // Suporte
  c.fillStyle = '#0c1a2c'
  c.beginPath(); c.moveTo(CX - 190, 628); c.lineTo(CX - 168, CY); c.lineTo(CX - 146, CY); c.lineTo(CX - 150, 628); c.fill()
  c.beginPath(); c.moveTo(CX + 190, 628); c.lineTo(CX + 168, CY); c.lineTo(CX + 146, CY); c.lineTo(CX + 150, 628); c.fill()
  c.fillStyle = cor; c.fillRect(CX - 192, 626, 384, 5)

  // Repositórios
  const topo = 14
  for (const col of g.colunas) {
    const x = CX + col.x * K, base = CY - (col.fundo - RB) * K + 4
    c.fillStyle = 'rgba(190,220,245,.08)'; c.fillRect(x - 13.4, topo, 26.8, base - topo)
    c.strokeStyle = 'rgba(200,228,250,.35)'; c.lineWidth = 1
    c.beginPath(); c.moveTo(x - 13.4, topo); c.lineTo(x - 13.4, base); c.moveTo(x + 13.4, topo); c.lineTo(x + 13.4, base); c.stroke()
  }

  // Fundo do globo
  const casca = c.createRadialGradient(CX - 50, CY - 60, 10, CX, CY, RP)
  casca.addColorStop(0, 'rgba(200,230,250,.10)'); casca.addColorStop(.85, 'rgba(150,195,225,.10)'); casca.addColorStop(1, 'rgba(205,235,255,.34)')
  c.fillStyle = casca; c.beginPath(); c.arc(CX, CY, RP, 0, Math.PI * 2); c.fill()

  for (const b of g.bolas) if (b.estado === 'coluna') bolaNoGlobo(c, sp, b)

  const dentro = g.bolas.filter(b => b.estado === 'globo').sort((a, b) => b.y - a.y)
  // De trás para a frente: bolas e pás de cada metade
  for (const conjunto of [-1, 1] as const) {
    pas(c, g, conjunto)
    for (const b of dentro) if ((b.y <= 0 ? 1 : -1) === conjunto) bolaNoGlobo(c, sp, b)
  }

  // Eixo, reflexos e contorno do acrílico
  c.fillStyle = '#c9d6e2'; c.beginPath(); c.arc(CX, CY, 11, 0, Math.PI * 2); c.fill()
  c.fillStyle = '#6d7f91'; c.beginPath(); c.arc(CX, CY, 5, 0, Math.PI * 2); c.fill()
  c.strokeStyle = 'rgba(215,238,255,.75)'; c.lineWidth = 2.5
  c.beginPath(); c.arc(CX, CY, RP, 0, Math.PI * 2); c.stroke()
  c.lineCap = 'round'; c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 6
  c.beginPath(); c.arc(CX, CY, RP - 13, 3.5, 4.3); c.stroke()
  c.lineWidth = 3; c.beginPath(); c.arc(CX, CY, RP - 13, .5, .9); c.stroke(); c.lineCap = 'butt'

  // Tubo de saída, rampa e recipiente
  const yFundo = CY + RP
  c.fillStyle = 'rgba(200,228,250,.14)'; c.fillRect(CX - 16, yFundo - 3, 32, 32)
  c.strokeStyle = 'rgba(215,238,255,.6)'; c.lineWidth = 1.5
  c.beginPath(); c.moveTo(CX - 16, yFundo - 3); c.lineTo(CX - 16, TRILHO_1); c.lineTo(fimRampa, TRILHO_1 + 10)
  c.moveTo(CX + 16, yFundo - 3); c.lineTo(CX + 16, yFundo + 26); c.stroke()
  if (!g.saidaAberta) { c.fillStyle = '#dfe8f0'; c.fillRect(CX - 16, yFundo - 2, 32, 4) }
  const inicio = CX - (g.dezenas - 1) * PASSO / 2
  c.fillStyle = 'rgba(255,255,255,.10)'; c.fillRect(inicio - 16, TRILHO_2 - 30, parede - inicio + 16, 30)
  c.strokeStyle = 'rgba(215,238,255,.6)'
  c.beginPath(); c.moveTo(inicio - 16, TRILHO_2 - 30); c.lineTo(inicio - 16, TRILHO_2); c.lineTo(parede, TRILHO_2); c.lineTo(parede, TRILHO_1 - 6); c.stroke()

  for (const b of g.bolas) if (b.estado === 'saida') bolaNoGlobo(c, sp, b)
  for (const b of g.bolas) {
    if (b.estado !== 'fora') continue
    const { x, y, giro } = caminhoFora(g.tempo - b.saiuEm, inicio + g.resultado.indexOf(b.n) * PASSO, fimRampa)
    const co = Math.cos(giro), si = Math.sin(giro)
    esfera(c, sp, b.n, x, y, RB * K, [co, 0, si, 0, 1, 0, -si, 0, co])
  }

  c.restore()

  c.fillStyle = 'rgba(210,226,242,.75)'; c.font = '500 13px system-ui, sans-serif'
  c.textAlign = 'center'; c.textBaseline = 'middle'
  c.fillText('Simulação — não é o sorteio oficial da CAIXA', CX, 723)
}
