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

// ═════════════════════════════════════════════════════════════════════════════
//  CONFERÊNCIA (resultado do concurso) — mesmo estilo bilhete
// ═════════════════════════════════════════════════════════════════════════════

export interface ResultadoBilheteParams {
  nomeGrupo: string; modalidade: string; concurso: number; data: string
  numeros: number[]; numeros2?: number[] | null
  premioDia: string; acumuladoAntes: string; acumuladoAtualizado: string
  apostas: { seq: number; idx: number; nome: string; nums: number[]; acertos: number; premiado: boolean; apostador?: string; participante?: string }[]
  premios: { descricaoFaixa: string; numeroDeGanhadores: number; valorPremio: number }[]
  ganhadores: { municipio: string; uf: string; ganhadores: number }[]
  acumulado: boolean; valorEstimadoProximo: number
  proximoConcurso?: number | null; dataProximoConcurso?: string | null
  parte?: number; totalPartes?: number; totalApostas?: number
}

const POR_LINHA_RES = 10
const R_RES = 19
const PASSO_RES = (PW - IN * 2) / POR_LINHA_RES

function bolinhas(ctx: Ctx, y: number, nums: number[], estilo: (n: number) => { fundo: string; borda: string; texto: string }, centralizar = false) {
  nums.forEach((n, i) => {
    const col = i % POR_LINHA_RES, row = Math.floor(i / POR_LINHA_RES)
    const naLinha = Math.min(POR_LINHA_RES, nums.length - row * POR_LINHA_RES)
    const desloc = centralizar ? (POR_LINHA_RES - naLinha) * PASSO_RES / 2 : 0
    const cx = PX + IN + desloc + PASSO_RES * col + PASSO_RES / 2
    const cy = y + R_RES + row * (R_RES * 2 + 8)
    const e = estilo(n)
    ctx.beginPath(); ctx.arc(cx, cy, R_RES, 0, Math.PI * 2)
    ctx.fillStyle = e.fundo; ctx.fill()
    ctx.lineWidth = 2; ctx.strokeStyle = e.borda; ctx.stroke()
    ctx.fillStyle = e.texto; ctx.textAlign = 'center'; ctx.font = `bold 15px ${MONO}`
    ctx.fillText(p2(n), cx, cy + 5)
  })
  return Math.ceil(nums.length / POR_LINHA_RES) * (R_RES * 2 + 8)
}

function rotuloCentro(ctx: Ctx, y: number, txt: string, cor = CINZA) {
  ctx.textAlign = 'center'; ctx.fillStyle = cor; ctx.font = `bold 12px ${MONO}`
  ctx.fillText(txt, W / 2, y)
}

/** Desenha o bilhete de resultado e devolve a altura usada. */
function desenharResultado(ctx: Ctx, r: ResultadoBilheteParams, H: number): number {
  const cor = COR[r.modalidade] ?? COR_PADRAO
  ctx.fillStyle = '#e5e7eb'; ctx.fillRect(0, 0, W, H)
  const topo = 30
  papel(ctx, topo, H - 30)

  // ── Cabeçalho
  let y = topo + 22
  ctx.fillStyle = cor.forte; ctx.fillRect(PX + IN, y, PW - IN * 2, 104)
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'
  ctx.font = `bold 13px ${MONO}`; ctx.fillText((r.nomeGrupo || 'BOLÃO').toUpperCase(), W / 2, y + 26)
  ctx.font = `bold 34px ${MONO}`; ctx.fillText(r.modalidade.toUpperCase(), W / 2, y + 64)
  ctx.font = `12px ${MONO}`; ctx.fillText(`RESULTADO · CONCURSO ${r.concurso} · ${r.data}`, W / 2, y + 88)
  if (r.parte && r.totalPartes && r.totalPartes > 1) {
    ctx.textAlign = 'right'; ctx.font = `bold 11px ${MONO}`
    ctx.fillText(`PARTE ${r.parte}/${r.totalPartes}`, PX + PW - IN - 10, y + 18)
  }
  y += 104 + 30

  // ── Sorteados
  const sorteados = [...r.numeros, ...(r.numeros2 || [])]
  const cheia = () => ({ fundo: cor.forte, borda: cor.escura, texto: '#ffffff' })
  if (r.numeros2?.length) {
    rotuloCentro(ctx, y, '1º SORTEIO'); y += 10
    y += bolinhas(ctx, y, r.numeros, cheia, true) + 18
    rotuloCentro(ctx, y, '2º SORTEIO'); y += 10
    y += bolinhas(ctx, y, r.numeros2, cheia, true) + 14
  } else {
    rotuloCentro(ctx, y, 'NÚMEROS SORTEADOS'); y += 10
    y += bolinhas(ctx, y, r.numeros, cheia, true) + 14
  }
  tracejado(ctx, y); y += 28

  // ── Valores do bolão
  linha(ctx, y, 'PRÊMIO DO DIA', r.premioDia, true); y += 24
  linha(ctx, y, 'ACUMULADO ANTES', r.acumuladoAntes); y += 24
  linha(ctx, y, 'NOVO ACUMULADO', r.acumuladoAtualizado, true); y += 20

  if (r.acumulado) {
    y += 10
    const h = r.valorEstimadoProximo > 0 ? 58 : 40
    ctx.fillStyle = '#fef3c7'; ctx.fillRect(PX + IN, y, PW - IN * 2, h)
    ctx.lineWidth = 2; ctx.strokeStyle = '#b45309'; ctx.strokeRect(PX + IN, y, PW - IN * 2, h)
    ctx.fillStyle = '#92400e'; ctx.textAlign = 'center'; ctx.font = `bold 16px ${MONO}`
    ctx.fillText('PRÊMIO ACUMULOU!', W / 2, y + 25)
    if (r.valorEstimadoProximo > 0) {
      ctx.font = `12px ${MONO}`
      ctx.fillText(`Estimativa do próximo: ${brl(r.valorEstimadoProximo)}`, W / 2, y + 46)
    }
    y += h
  }
  y += 16
  tracejado(ctx, y); y += 28

  // ── Premiação por faixa
  if (r.premios.length) {
    rotuloCentro(ctx, y, 'PREMIAÇÃO'); y += 26
    ctx.font = `11px ${MONO}`; ctx.fillStyle = CINZA
    ctx.textAlign = 'left'; ctx.fillText('FAIXA', PX + IN, y)
    ctx.textAlign = 'center'; ctx.fillText('GANHADORES', W / 2 + 40, y)
    ctx.textAlign = 'right'; ctx.fillText('PRÊMIO', PX + PW - IN, y)
    y += 22
    r.premios.forEach((pr, i) => {
      const fx1 = i === 0
      ctx.fillStyle = fx1 ? cor.escura : TINTA; ctx.font = `${fx1 ? 'bold ' : ''}13px ${MONO}`
      ctx.textAlign = 'left'; ctx.fillText((pr.descricaoFaixa || '').slice(0, 20), PX + IN, y)
      ctx.textAlign = 'center'; ctx.fillText((pr.numeroDeGanhadores || 0).toLocaleString('pt-BR'), W / 2 + 40, y)
      ctx.textAlign = 'right'
      ctx.fillText(fx1 && r.acumulado ? 'ACUMULADO' : brl(Number(pr.valorPremio || 0)), PX + PW - IN, y)
      y += 22
    })
    y += 4
    tracejado(ctx, y); y += 28
  }

  // ── Ganhadores da faixa principal
  if (r.ganhadores.length && !r.acumulado) {
    rotuloCentro(ctx, y, 'GANHADORES'); y += 24
    for (const g of r.ganhadores) {
      linha(ctx, y, `${g.municipio} · ${g.uf}`.slice(0, 34), String(g.ganhadores || 1)); y += 22
    }
    y += 4
    tracejado(ctx, y); y += 28
  }

  // ── Apostas do bolão com acertos
  if (r.apostas.length) {
    rotuloCentro(ctx, y, `APOSTAS DO BOLÃO (${r.totalApostas ?? r.apostas.length})`); y += 28
    for (const ap of r.apostas) {
      const nome = (ap.nome || ap.apostador || ap.participante || '').trim()
      const seq = ap.seq || ap.idx + 1 || 1
      ctx.textAlign = 'left'; ctx.fillStyle = cor.escura; ctx.font = `bold 13px ${MONO}`
      ctx.fillText(`JOGO ${p2(seq)}${nome ? '  ' + nome.toUpperCase().slice(0, 22) : ''}`, PX + IN, y)
      const txt = ap.premiado ? `★ ${ap.acertos} ACERTOS` : `${ap.acertos} acerto${ap.acertos === 1 ? '' : 's'}`
      ctx.textAlign = 'right'
      ctx.fillStyle = ap.premiado ? '#15803d' : ap.acertos > 0 ? '#b45309' : CINZA
      ctx.font = `${ap.premiado ? 'bold ' : ''}13px ${MONO}`
      ctx.fillText(txt, PX + PW - IN, y)
      y += 12
      const nums = [...ap.nums].sort((a, b) => a - b)
      y += bolinhas(ctx, y, nums, n => sorteados.includes(n)
        ? { fundo: cor.forte, borda: cor.escura, texto: '#ffffff' }
        : { fundo: '#ffffff', borda: '#d1d5db', texto: '#9ca3af' }) + 22
    }
    tracejado(ctx, y - 4); y += 24
  }

  // ── Próximo concurso + rodapé
  if (r.proximoConcurso) {
    linha(ctx, y, 'PRÓXIMO CONCURSO', `${r.proximoConcurso}${r.dataProximoConcurso ? ' · ' + r.dataProximoConcurso : ''}`); y += 30
  }
  ctx.textAlign = 'center'; ctx.fillStyle = '#9ca3af'; ctx.font = `10px ${MONO}`
  ctx.fillText('loterias.gldtecnologia.com.br · conferência automática', W / 2, y)
  ctx.fillText('Conferência do bolão. Não é documento oficial da CAIXA.', W / 2, y + 14)
  return y + 14 + 50
}

export async function gerarImagemResultadoBilhete(r: ResultadoBilheteParams): Promise<Buffer> {
  // 1ª passada mede a altura; 2ª desenha no tamanho certo
  const rascunho = createCanvas(W, 12000)
  const H = desenharResultado(rascunho.getContext('2d') as Ctx, r, 12000)
  const canvas = createCanvas(W, H)
  desenharResultado(canvas.getContext('2d') as Ctx, r, H)
  return canvas.toBuffer('image/png')
}
