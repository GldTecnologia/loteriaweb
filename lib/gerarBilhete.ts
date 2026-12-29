// lib/gerarBilhete.ts — comprovante do bolão no estilo "bilhete de lotérica"
// (papel de bobina, serrilhado, fonte de máquina), com a identidade do PRÓPRIO bolão.
// Não reproduz marca, logo nem layout oficial da CAIXA — traz o aviso no rodapé.

import { createCanvas, loadImage, CanvasRenderingContext2D } from 'canvas'
import QRCode from 'qrcode'

type Ctx = CanvasRenderingContext2D

const COR: Record<string, { forte: string; escura: string; clara: string }> = {
  'Mega-Sena':  { forte: '#00A651', escura: '#005229', clara: '#e6f7ee' },
  'Lotofácil':  { forte: '#91278F', escura: '#4a0f78', clara: '#f5e8f5' },
  'Quina':      { forte: '#2E3192', escura: '#1c1e5e', clara: '#e8e9f5' },
  'Dupla Sena': { forte: '#A62B43', escura: '#6b1529', clara: '#f5e8eb' },
}
const COR_PADRAO = { forte: '#1e3a8a', escura: '#0f172a', clara: '#eff6ff' }

const W = 600          // largura da imagem
const PX = 40          // margem do papel
const PW = W - PX * 2  // largura do papel
const IN = 28          // margem interna do papel
const MONO = 'monospace'
const TINTA = '#1f2937'
const CINZA = '#6b7280'

export interface BilheteParams {
  modalidade: string
  concurso: string | number
  dataSorteio: string          // DD/MM/AAAA
  horaSorteio?: string | null
  participante: string
  registradoEm: string         // DD/MM/AAAA HH:MM
  jogos: { seq: number | string; numeros: number[] }[]
  valor: number
  pago: boolean
  codigo: string               // codigo_autenticacao (uuid)
  nomeBolao?: string
}

const brl = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
const p2 = (n: number) => String(n).padStart(2, '0')

function tracejado(ctx: Ctx, y: number) {
  ctx.save()
  ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 5])
  ctx.beginPath(); ctx.moveTo(PX + IN, y); ctx.lineTo(PX + PW - IN, y); ctx.stroke()
  ctx.restore()
}

function linha(ctx: Ctx, y: number, rotulo: string, valor: string, destaque = false) {
  ctx.textAlign = 'left'; ctx.fillStyle = CINZA; ctx.font = `13px ${MONO}`
  ctx.fillText(rotulo, PX + IN, y)
  ctx.textAlign = 'right'; ctx.fillStyle = TINTA; ctx.font = `${destaque ? 'bold 15px' : 'bold 13px'} ${MONO}`
  ctx.fillText(valor, PX + PW - IN, y)
}

/** Papel com serrilhado em cima e embaixo. */
function papel(ctx: Ctx, y0: number, y1: number) {
  const dente = 10
  ctx.beginPath()
  ctx.moveTo(PX, y0 + dente)
  for (let x = PX; x < PX + PW; x += dente * 2) {
    ctx.lineTo(x + dente, y0); ctx.lineTo(Math.min(x + dente * 2, PX + PW), y0 + dente)
  }
  ctx.lineTo(PX + PW, y1 - dente)
  for (let x = PX + PW; x > PX; x -= dente * 2) {
    ctx.lineTo(x - dente, y1); ctx.lineTo(Math.max(x - dente * 2, PX), y1 - dente)
  }
  ctx.closePath()
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.18)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4
  ctx.fillStyle = '#fffdf7'; ctx.fill()
  ctx.restore()
}

export async function gerarImagemBilhete(b: BilheteParams): Promise<Buffer> {
  const cor = COR[b.modalidade] ?? COR_PADRAO
  const POR_LINHA = 10
  const R = 19                                     // raio da bolinha
  const PASSO = (PW - IN * 2) / POR_LINHA
  const alturaJogo = (n: number) => 30 + Math.ceil(n / POR_LINHA) * (R * 2 + 8) + 8

  const alturaJogos = b.jogos.reduce((s, j) => s + alturaJogo(j.numeros.length), 0)
  const H = 40 + 150 + 150 + alturaJogos + 330

  const canvas = createCanvas(W, H)
  const ctx = canvas.getContext('2d') as Ctx
  ctx.fillStyle = '#e5e7eb'; ctx.fillRect(0, 0, W, H)
  const topo = 30, base = H - 30
  papel(ctx, topo, base)

  // ── Cabeçalho na cor da modalidade
  let y = topo + 22
  ctx.fillStyle = cor.forte
  ctx.fillRect(PX + IN, y, PW - IN * 2, 96)
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'
  ctx.font = `bold 13px ${MONO}`
  ctx.fillText((b.nomeBolao || 'BOLÃO').toUpperCase(), W / 2, y + 26)
  ctx.font = `bold 34px ${MONO}`
  ctx.fillText(b.modalidade.toUpperCase(), W / 2, y + 64)
  ctx.font = `12px ${MONO}`
  ctx.fillText('COMPROVANTE DE PARTICIPAÇÃO', W / 2, y + 86)
  y += 96 + 30

  // ── Dados
  linha(ctx, y, 'CONCURSO', String(b.concurso), true); y += 24
  linha(ctx, y, 'SORTEIO', `${b.dataSorteio}${b.horaSorteio ? ' ' + b.horaSorteio : ''}`); y += 24
  linha(ctx, y, 'PARTICIPANTE', b.participante.toUpperCase().slice(0, 26)); y += 24
  linha(ctx, y, 'REGISTRO', b.registradoEm); y += 24
  linha(ctx, y, 'JOGOS', `${b.jogos.length} jogo${b.jogos.length > 1 ? 's' : ''}`); y += 20
  tracejado(ctx, y); y += 28

  // ── Jogos (dezenas em bolinhas, como no volante)
  for (const j of b.jogos) {
    ctx.textAlign = 'left'; ctx.fillStyle = cor.escura; ctx.font = `bold 13px ${MONO}`
    ctx.fillText(`JOGO ${typeof j.seq === 'number' ? p2(j.seq) : j.seq}`, PX + IN, y)
    ctx.textAlign = 'right'; ctx.fillStyle = CINZA; ctx.font = `12px ${MONO}`
    ctx.fillText(`${j.numeros.length} dezenas`, PX + PW - IN, y)
    y += 14
    const nums = [...j.numeros].sort((a, c) => a - c)
    nums.forEach((n, i) => {
      const col = i % POR_LINHA, row = Math.floor(i / POR_LINHA)
      const cx = PX + IN + PASSO * col + PASSO / 2
      const cy = y + R + row * (R * 2 + 8)
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2)
      ctx.fillStyle = cor.clara; ctx.fill()
      ctx.lineWidth = 2; ctx.strokeStyle = cor.forte; ctx.stroke()
      ctx.fillStyle = cor.escura; ctx.textAlign = 'center'; ctx.font = `bold 15px ${MONO}`
      ctx.fillText(p2(n), cx, cy + 5)
    })
    y += Math.ceil(nums.length / POR_LINHA) * (R * 2 + 8) + 24
  }
  tracejado(ctx, y - 6); y += 26

  // ── Valor e situação
  linha(ctx, y, 'VALOR DA COTA', brl(b.valor), true); y += 30
  const selo = b.pago ? { txt: 'PAGO', cor: '#15803d', bg: '#dcfce7' } : { txt: 'PAGAMENTO PENDENTE', cor: '#b45309', bg: '#fef3c7' }
  ctx.font = `bold 18px ${MONO}`
  const sw = ctx.measureText(selo.txt).width + 40
  ctx.fillStyle = selo.bg; ctx.fillRect(W / 2 - sw / 2, y - 22, sw, 34)
  ctx.lineWidth = 2; ctx.strokeStyle = selo.cor; ctx.strokeRect(W / 2 - sw / 2, y - 22, sw, 34)
  ctx.fillStyle = selo.cor; ctx.textAlign = 'center'
  ctx.fillText(selo.txt, W / 2, y + 1)
  y += 34
  tracejado(ctx, y); y += 18

  // ── Código de autenticação + QR de conferência
  const qr = await loadImage(await QRCode.toBuffer(b.codigo, { type: 'png', width: 130, margin: 1 }))
  ctx.drawImage(qr, PX + PW - IN - 120, y, 120, 120)
  ctx.textAlign = 'left'; ctx.fillStyle = CINZA; ctx.font = `12px ${MONO}`
  ctx.fillText('CÓDIGO DE AUTENTICAÇÃO', PX + IN, y + 22)
  ctx.fillStyle = TINTA; ctx.font = `bold 14px ${MONO}`
  const cod = b.codigo.toUpperCase()
  ctx.fillText(cod.slice(0, 18), PX + IN, y + 48)
  ctx.fillText(cod.slice(18), PX + IN, y + 70)
  ctx.fillStyle = CINZA; ctx.font = `11px ${MONO}`
  ctx.fillText('Guarde este comprovante.', PX + IN, y + 100)
  y += 140

  // ── Aviso
  ctx.textAlign = 'center'; ctx.fillStyle = '#9ca3af'; ctx.font = `10px ${MONO}`
  ctx.fillText('Comprovante de participação no bolão.', W / 2, y)
  ctx.fillText('Não é bilhete oficial da CAIXA.', W / 2, y + 14)

  return canvas.toBuffer('image/png')
}
