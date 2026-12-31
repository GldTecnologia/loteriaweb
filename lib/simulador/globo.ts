// lib/simulador/globo.ts — motor físico do globo usado em Incluir Jogos (sem DOM, roda também no Node).
//
// CONFIRMADO em fontes públicas (ver DOCUMENTACAO.md, seção 2.10):
//   universo de dezenas, repositórios em colunas acima do globo, carga automática no acionamento,
//   cor da bola pela terminação, borracha maciça de 66 g e 50 mm, bola só vale quando sai
//   completamente do globo, ~1 minuto de sorteio na Mega-Sena.
// HIPÓTESE (não encontramos publicado): raio do globo, formato e rotação das pás, atrito,
//   elasticidade, tamanho e posição da saída e intervalo entre bolas. Ficam fixos em FISICA.
import type { Modalidade } from '@/types'

/** Bolas em cada globo (01 a total) e em cada coluna do repositório. */
export const BOLAS: Record<Modalidade, { total: number; porColuna: number }> = {
  'Mega-Sena':  { total: 60, porColuna: 10 },
  'Lotofácil':  { total: 25, porColuna: 5 },
  'Quina':      { total: 80, porColuna: 10 },
  'Dupla Sena': { total: 50, porColuna: 10 },
}

export const FISICA = {
  dt: 1 / 240,
  raioBola: 0.025,      // 50 mm de diâmetro
  massa: 0.066,         // 66 g
  raioGlobo: 0.30,
  gravidade: 9.81,
  densidadeAr: 1.2,
  arrasto: 0.47,        // coeficiente de arrasto da esfera
  elasticidadeBola: 0.6,
  elasticidadeParede: 0.65,
  atritoBola: 0.4,
  atritoParede: 0.3,
  rpm: 46,
  pas: 3,               // por conjunto; são dois conjuntos no mesmo eixo, em sentidos opostos
  paLargura: 0.15,      // alcance de cada conjunto na profundidade, a partir do centro
  paInicio: 0.035,
  paFolga: 0.012,       // distância entre a ponta da pá e o acrílico
  raioSaida: 0.024,     // deslocamento máximo do centro da bola para ela cair na saída
  mistura: 10,          // segundos de embaralhamento depois da última bola entrar
}

export type EstadoBola = 'coluna' | 'globo' | 'saida' | 'fora'

export interface Bola {
  n: number
  estado: EstadoBola
  coluna: number
  x: number; y: number; z: number        // x: lateral · y: profundidade (+ = longe de quem vê) · z: altura
  vx: number; vy: number; vz: number
  wx: number; wy: number; wz: number     // rotação da bola
  m: number[]                            // orientação 3×3 (por linhas), para desenhar o número girando
  saiuEm: number
}

export type FaseGlobo = 'pronto' | 'carregando' | 'embaralhando' | 'extraindo' | 'concluido'

/** Gerador sfc32 com 128 bits de semente. */
function criarRng(s: Uint32Array): () => number {
  let a = s[0] | 0, b = s[1] | 0, c = s[2] | 0, d = s[3] | 0
  const prox = () => {
    const t = (((a + b) | 0) + d) | 0
    d = (d + 1) | 0
    a = b ^ (b >>> 9)
    b = (c + (c << 3)) | 0
    c = ((c << 21) | (c >>> 11))
    c = (c + t) | 0
    return (t >>> 0) / 4294967296
  }
  for (let i = 0; i < 16; i++) prox()
  return prox
}

export function novaSemente(): Uint32Array {
  return crypto.getRandomValues(new Uint32Array(4))
}

export class Globo {
  readonly dezenas: number
  readonly intervalo: number
  readonly bolas: Bola[]
  readonly colunas: { x: number; fundo: number }[]
  readonly resultado: number[] = []
  passos = 0
  acionado = false
  saidaAberta = false
  private readonly rng: () => number
  private readonly faseInicial: number
  private readonly atrasoColuna: number[]
  private carregadoEm = -1
  private proximaAbertura = Infinity
  private naSaida: Bola | null = null

  constructor(modalidade: Modalidade, dezenas: number, semente: Uint32Array = novaSemente()) {
    const { total, porColuna } = BOLAS[modalidade]
    if (!(dezenas >= 1 && dezenas < total)) throw new Error('Quantidade de números inválida para o globo')
    this.dezenas = dezenas
    this.intervalo = dezenas <= 6 ? 9 : 5            // jogos maiores saem em ritmo mais rápido
    this.rng = criarRng(semente)
    this.faseInicial = this.rng() * Math.PI * 2
    const r = FISICA.raioBola, R = FISICA.raioGlobo
    const nCol = Math.ceil(total / porColuna)
    this.colunas = Array.from({ length: nCol }, (_, c) => {
      const x = (c - (nCol - 1) / 2) * 0.0525
      return { x, fundo: Math.sqrt(R * R - x * x) + r }
    })
    // As comportas das colunas não abrem exatamente no mesmo instante
    this.atrasoColuna = this.colunas.map(() => this.rng() * 0.25)
    // Sequência numérica nos repositórios, como os auditores conferem: 01 embaixo, 02 acima...
    this.bolas = Array.from({ length: total }, (_, i) => {
      const coluna = Math.floor(i / porColuna)
      return {
        n: i + 1, estado: 'coluna' as EstadoBola, coluna,
        x: this.colunas[coluna].x, y: 0, z: this.colunas[coluna].fundo + (i % porColuna) * 2 * r,
        vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0,
        m: [1, 0, 0, 0, 1, 0, 0, 0, 1], saiuEm: 0,
      }
    })
  }

  get tempo() { return this.passos * FISICA.dt }
  get concluido() { return this.resultado.length === this.dezenas }
  /** Ângulo de cada conjunto de pás: 1 = metade da frente, -1 = metade de trás. */
  anguloPas(conjunto: 1 | -1) {
    return conjunto * (this.faseInicial + (this.acionado ? this.tempo * FISICA.rpm * Math.PI / 30 : 0))
  }
  get fase(): FaseGlobo {
    if (!this.acionado) return 'pronto'
    if (this.concluido) return 'concluido'
    if (this.carregadoEm < 0) return 'carregando'
    return this.resultado.length === 0 && !this.saidaAberta ? 'embaralhando' : 'extraindo'
  }
  /** Segundos até a saída abrir de novo (0 = já aberta, esperando a bola cair). */
  get faltam() { return this.saidaAberta ? 0 : Math.max(0, this.proximaAbertura - this.tempo) }

  acionar() { this.acionado = true }

  /** Avança um passo. Devolve o número quando uma bola termina de sair do globo. */
  passo(): number | null {
    if (!this.acionado) return null
    this.passos++
    this.descerColunas()
    this.mover()
    this.colidirPas()
    this.colidirBolas()
    this.colidirParede()
    return this.controlarSaida()
  }

  private descerColunas() {
    if (this.carregadoEm >= 0) return
    const { dt, raioBola: r, gravidade } = FISICA
    const abaixo: (Bola | undefined)[] = []
    let restam = false
    for (const b of this.bolas) {               // em cada coluna, a ordem é de baixo para cima
      if (b.estado !== 'coluna') continue
      restam = true
      if (this.tempo < this.atrasoColuna[b.coluna]) continue
      b.vz = Math.max(-1.2, b.vz - gravidade * dt)
      b.z += b.vz * dt
      const outra = abaixo[b.coluna]
      if (outra && b.z < outra.z + 2 * r) { b.z = outra.z + 2 * r; b.vz = outra.vz }
      abaixo[b.coluna] = b
      if (b.z <= this.colunas[b.coluna].fundo - 2 * r) {
        b.estado = 'globo'
        // Folga do tubo: pequenas diferenças na entrada, que as colisões amplificam
        b.vx = (this.rng() - 0.5) * 0.3; b.vy = (this.rng() - 0.5) * 0.3
        b.y = (this.rng() - 0.5) * 0.004
        b.wx = (this.rng() - 0.5) * 6; b.wy = (this.rng() - 0.5) * 6; b.wz = (this.rng() - 0.5) * 6
      }
    }
    if (!restam) {
      this.carregadoEm = this.tempo
      this.proximaAbertura = this.tempo + FISICA.mistura
    }
  }

  private mover() {
    const { dt, gravidade, raioBola: r, massa, densidadeAr, arrasto } = FISICA
    const kAr = 0.5 * densidadeAr * arrasto * Math.PI * r * r / massa
    for (const b of this.bolas) {
      if (b.estado !== 'globo' && b.estado !== 'saida') continue
      b.vz -= gravidade * dt
      const f = 1 - kAr * Math.hypot(b.vx, b.vy, b.vz) * dt
      b.vx *= f; b.vy *= f; b.vz *= f
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt
      girar(b, dt)
    }
  }

  private colidirPas() {
    const { raioBola: r, raioGlobo: R, rpm, pas, paLargura, paInicio, paFolga, elasticidadeParede: e, atritoParede: mu } = FISICA
    const frente = this.anguloPas(1), tras = this.anguloPas(-1)
    for (const b of this.bolas) {
      if (b.estado !== 'globo' || Math.abs(b.y) > paLargura) continue
      const omega = (b.y <= 0 ? 1 : -1) * rpm * Math.PI / 30
      const base = b.y <= 0 ? frente : tras
      const ponta = Math.sqrt(R * R - b.y * b.y) - paFolga      // a pá acompanha a curva do globo
      for (let k = 0; k < pas; k++) {
        const a = base + k * 2 * Math.PI / pas
        const co = Math.cos(a), si = Math.sin(a)
        const longo = b.x * co + b.z * si
        if (longo < paInicio || longo > ponta) continue
        const dist = -b.x * si + b.z * co
        if (Math.abs(dist) >= r) continue
        const lado = dist >= 0 ? 1 : -1
        const nx = -si * lado, nz = co * lado
        b.x += nx * (r - Math.abs(dist)); b.z += nz * (r - Math.abs(dist))
        // Velocidade da pá no ponto de contato
        contatoFixo(b, nx, 0, nz, -omega * longo * si, 0, omega * longo * co, e, mu)
      }
    }
  }

  private colidirBolas() {
    const { raioBola: r, elasticidadeBola: e, atritoBola: mu } = FISICA
    const B = this.bolas.filter(b => b.estado === 'globo' || b.estado === 'saida'), d2 = 4 * r * r
    for (let i = 0; i < B.length; i++) {
      const a = B[i]
      for (let j = i + 1; j < B.length; j++) {
        const b = B[j]
        const dx = b.x - a.x
        if (dx >= 2 * r || dx <= -2 * r) continue
        const dy = b.y - a.y, dz = b.z - a.z
        const q = dx * dx + dy * dy + dz * dz
        if (q >= d2 || q < 1e-12) continue
        const l = Math.sqrt(q), nx = dx / l, ny = dy / l, nz = dz / l
        const s = (2 * r - l) / 2
        a.x -= nx * s; a.y -= ny * s; a.z -= nz * s
        b.x += nx * s; b.y += ny * s; b.z += nz * s
        // Velocidade relativa no ponto de contato, com a rotação das duas bolas
        const sx = (a.wx + b.wx) * r, sy = (a.wy + b.wy) * r, sz = (a.wz + b.wz) * r
        const rx = b.vx - a.vx - (sy * nz - sz * ny)
        const ry = b.vy - a.vy - (sz * nx - sx * nz)
        const rz = b.vz - a.vz - (sx * ny - sy * nx)
        const vn = rx * nx + ry * ny + rz * nz
        if (vn >= 0) continue
        const jn = -(1 + (vn < -0.15 ? e : 0)) * vn / 2       // impulso por unidade de massa
        let tx = rx - vn * nx, ty = ry - vn * ny, tz = rz - vn * nz
        const vt = Math.hypot(tx, ty, tz)
        const jt = vt > 1e-9 ? Math.min(mu * jn, vt / 7) / vt : 0
        tx *= -jt; ty *= -jt; tz *= -jt
        const ix = jn * nx + tx, iy = jn * ny + ty, iz = jn * nz + tz
        a.vx -= ix; a.vy -= iy; a.vz -= iz
        b.vx += ix; b.vy += iy; b.vz += iz
        const g = 2.5 / r                                      // r / (2/5 r²)
        const gx = -(ny * tz - nz * ty) * g, gy = -(nz * tx - nx * tz) * g, gz = -(nx * ty - ny * tx) * g
        a.wx += gx; a.wy += gy; a.wz += gz
        b.wx += gx; b.wy += gy; b.wz += gz
      }
    }
  }

  private colidirParede() {
    const { raioBola: r, raioGlobo: R, raioSaida, elasticidadeParede: e, atritoParede: mu } = FISICA
    const lim = R - r
    for (const b of this.bolas) {
      if (b.estado === 'saida') {                              // dentro do tubo de saída
        const rho = Math.hypot(b.x, b.y), folga = 0.004
        if (rho > folga) { b.x *= folga / rho; b.y *= folga / rho; b.vx *= 0.5; b.vy *= 0.5 }
        continue
      }
      if (b.estado !== 'globo') continue
      const q = Math.hypot(b.x, b.y, b.z)
      if (q <= lim) continue
      if (this.saidaAberta && !this.naSaida && b.z < 0 && Math.hypot(b.x, b.y) < raioSaida) {
        // Sobre a abertura não há parede: se der tempo de afundar, a bola foi capturada
        if (q > lim + 0.006) { b.estado = 'saida'; this.naSaida = b }
        continue
      }
      const nx = -b.x / q, ny = -b.y / q, nz = -b.z / q
      b.x = -nx * lim; b.y = -ny * lim; b.z = -nz * lim
      contatoFixo(b, nx, ny, nz, 0, 0, 0, e, mu)
    }
  }

  private controlarSaida(): number | null {
    const { raioBola: r, raioGlobo: R } = FISICA
    const b = this.naSaida
    if (b && b.z < -(R + r)) {                                 // saiu completamente: vale
      b.estado = 'fora'; b.saiuEm = this.tempo
      this.naSaida = null; this.saidaAberta = false
      this.resultado.push(b.n)
      this.proximaAbertura = this.concluido ? Infinity : this.proximaAbertura + this.intervalo
      return b.n
    }
    if (!this.saidaAberta && this.tempo >= this.proximaAbertura) this.saidaAberta = true
    return null
  }
}

/** Contato da bola com superfície fixa ou móvel; n aponta da superfície para a bola. */
function contatoFixo(b: Bola, nx: number, ny: number, nz: number, ux: number, uy: number, uz: number, e: number, mu: number) {
  const r = FISICA.raioBola
  // v + w × (−r n) − u
  const rx = b.vx - r * (b.wy * nz - b.wz * ny) - ux
  const ry = b.vy - r * (b.wz * nx - b.wx * nz) - uy
  const rz = b.vz - r * (b.wx * ny - b.wy * nx) - uz
  const vn = rx * nx + ry * ny + rz * nz
  if (vn >= 0) return
  const jn = -(1 + (vn < -0.15 ? e : 0)) * vn
  let tx = rx - vn * nx, ty = ry - vn * ny, tz = rz - vn * nz
  const vt = Math.hypot(tx, ty, tz)
  const jt = vt > 1e-9 ? Math.min(mu * jn, vt * 2 / 7) / vt : 0
  tx *= -jt; ty *= -jt; tz *= -jt
  b.vx += jn * nx + tx; b.vy += jn * ny + ty; b.vz += jn * nz + tz
  const g = 2.5 / r
  b.wx -= (ny * tz - nz * ty) * g; b.wy -= (nz * tx - nx * tz) * g; b.wz -= (nx * ty - ny * tx) * g
}

/** Atualiza a orientação da bola (fórmula de Rodrigues). */
function girar(b: Bola, dt: number) {
  const w = Math.hypot(b.wx, b.wy, b.wz)
  if (w < 1e-6) return
  const a = w * dt, x = b.wx / w, y = b.wy / w, z = b.wz / w
  const s = Math.sin(a), c = Math.cos(a), t = 1 - c, m = b.m
  const r0 = t * x * x + c, r1 = t * x * y - s * z, r2 = t * x * z + s * y
  const r3 = t * x * y + s * z, r4 = t * y * y + c, r5 = t * y * z - s * x
  const r6 = t * x * z - s * y, r7 = t * y * z + s * x, r8 = t * z * z + c
  for (let k = 0; k < 3; k++) {
    const p = m[k], q = m[k + 3], u = m[k + 6]
    m[k] = r0 * p + r1 * q + r2 * u
    m[k + 3] = r3 * p + r4 * q + r5 * u
    m[k + 6] = r6 * p + r7 * q + r8 * u
  }
}
