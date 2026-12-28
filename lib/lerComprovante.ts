// lib/lerComprovante.ts — leitura GRATUITA de comprovante PIX (sem IA)
// PDF com texto → texto direto | PDF imagem / JPG / PNG → OCR (tesseract.js, português)
// Testado com RecargaPay, Banco do Brasil, Nubank e Caixa (ver ROBO_PAGAMENTO.md §4.0.2)

import os from 'os'
import path from 'path'
import { mkdir } from 'fs/promises'

export interface DadosComprovante {
  ehPix: boolean
  valor: number | null
  data: string | null          // YYYY-MM-DD
  e2e: string | null           // ID fim-a-fim do PIX (32 chars)
  candidatosTxid: string[]     // sequências hex encontradas (possíveis txid do nosso QR)
}

// ─── OCR (worker único, chamadas em fila) ──────────────────────────────────────

type TessWorker = Awaited<ReturnType<typeof import('tesseract.js')['createWorker']>>

declare global {
  var _ocr: { worker: Promise<TessWorker> | null; fila: Promise<unknown> } | undefined
}

function ocrState() {
  if (!global._ocr) global._ocr = { worker: null, fila: Promise.resolve() }
  return global._ocr
}

async function getWorker(): Promise<TessWorker> {
  const s = ocrState()
  if (!s.worker) {
    s.worker = (async () => {
      const { createWorker } = await import('tesseract.js')
      // Idioma "por" é baixado na 1ª vez e fica em cache fora do projeto
      const cachePath = process.env.OCR_CACHE_PATH || path.join(os.homedir(), '.wa-loteria-ocr')
      await mkdir(cachePath, { recursive: true })
      return createWorker('por', 1, { cachePath })
    })()
    s.worker.catch(() => { s.worker = null })
  }
  return s.worker
}

function naFila<T>(fn: () => Promise<T>): Promise<T> {
  const s = ocrState()
  const p = s.fila.then(fn, fn)
  s.fila = p.catch(() => {})
  return p
}

// Imagens muito altas → fatias com sobreposição (senão o Tesseract pula linhas)
async function ocrImagem(buf: Buffer): Promise<string> {
  const { loadImage, createCanvas } = await import('@napi-rs/canvas')
  const worker = await getWorker()
  const img = await loadImage(buf)
  const FATIA = 1400, SOBRA = 120
  if (img.height <= FATIA * 1.5) return (await worker.recognize(buf)).data.text

  const partes: string[] = []
  for (let y = 0; y < img.height; y += FATIA - SOBRA) {
    const h = Math.min(FATIA, img.height - y)
    const c = createCanvas(img.width, h)
    c.getContext('2d').drawImage(img, 0, y, img.width, h, 0, 0, img.width, h)
    partes.push((await worker.recognize(c.toBuffer('image/png'))).data.text)
    if (y + h >= img.height) break
  }
  return partes.join('\n')
}

async function textoDoPdf(buf: Buffer): Promise<string> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise
  const page = await doc.getPage(1)

  // 1) PDF com texto embutido
  const tc = await page.getTextContent()
  const texto = tc.items.map(i => ('str' in i ? i.str : '')).join('\n').trim()
  if (texto.length > 50) return texto

  // 2) PDF que é só imagem (ex.: Caixa) → renderiza e faz OCR
  const { createCanvas } = await import('@napi-rs/canvas')
  const vp = page.getViewport({ scale: 2 })
  const canvas = createCanvas(vp.width, vp.height)
  // Só canvasContext: passar `canvas` junto trava a renderização no Node
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp } as any).promise
  return ocrImagem(canvas.toBuffer('image/png'))
}

/** Extrai o texto de um comprovante (imagem ou PDF). */
export function lerTextoComprovante(buf: Buffer, mimetype: string): Promise<string> {
  return naFila(() => mimetype.includes('pdf') ? textoDoPdf(buf) : ocrImagem(buf))
}

// ─── Extração por regras ──────────────────────────────────────────────────────

const MESES: Record<string, number> = {
  jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12,
}

export function extrairDados(texto: string): DadosComprovante {
  const t = texto.replace(/\r/g, '')
  const compacto = t.replace(/\s+/g, '')

  // Valor: primeiro "R$ 99,99"
  const mValor = t.match(/R\$\s*([\d.]+,\d{2})/)
  const valor = mValor ? Number(mValor[1].replace(/\./g, '').replace(',', '.')) : null

  // Data: 11/12/2026 | "15 jun. 2026" | "15jun. 2026" | "20 DEZ 2026"
  let data: string | null = null
  const d1 = t.match(/(\d{2})\/(\d{2})\/(\d{4})/)
  const d2 = t.match(/(\d{1,2})\s*(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\.?\s+(\d{4})/i)
  if (d1) data = `${d1[3]}-${d1[2]}-${d1[1]}`
  else if (d2) data = `${d2[3]}-${String(MESES[d2[2].toLowerCase()]).padStart(2, '0')}-${d2[1].padStart(2, '0')}`

  // E2E: E + 8 dígitos (ISPB) + 12 dígitos (data/hora) + 11 alfanum. OCR troca 0→O e l→/ ou |
  const mE2E = compacto.match(/E[\dO]{8}20[\dO]{10}[A-Za-z0-9/|]{11}/)
  const e2e = mE2E
    ? mE2E[0].slice(0, 21).replace(/O/g, '0') + mE2E[0].slice(21).replace(/[/|]/g, 'l')
    : null

  // Candidatos a txid (hex maiúsculo). Corrige trocas comuns do OCR: O→0, S→5, I/L→1
  const norm = compacto.toUpperCase().replace(/O/g, '0').replace(/S/g, '5').replace(/[IL]/g, '1')
  const candidatosTxid = [...new Set(norm.match(/[0-9A-F]{16,}/g) || [])]

  return { ehPix: /pix/i.test(t), valor, data, e2e, candidatosTxid }
}

// ─── Casamento com cobranças pendentes ────────────────────────────────────────

function levenshtein(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}

/**
 * Procura algum txid pendente dentro dos candidatos lidos.
 * txid completo (25) aceita até 4 erros de OCR; prefixo "Auth:" (16) até 2.
 * Testado contra 500 txids aleatórios: zero falso positivo.
 */
export function casarTxid(candidatos: string[], txidsPendentes: string[]): { txid: string; erros: number } | null {
  let melhor: { txid: string; erros: number } | null = null
  for (const txid of txidsPendentes) {
    const alvos: Array<[string, number]> = [[txid.toUpperCase(), 4], [txid.toUpperCase().slice(0, 16), 2]]
    for (const [alvo, max] of alvos) {
      for (const c of candidatos) {
        for (let i = 0; i + alvo.length <= c.length + 1; i++) {
          const e = Math.min(
            levenshtein(alvo, c.slice(i, i + alvo.length)),
            levenshtein(alvo, c.slice(i, i + alvo.length + 1)),
          )
          if (e <= max && (!melhor || e < melhor.erros)) melhor = { txid, erros: e }
        }
      }
    }
  }
  return melhor
}

/** Confere se o recebedor do comprovante é o titular da chave PIX (aceita "Marcos V A Silva"). */
export function confereRecebedor(texto: string, nomeTitular: string | null | undefined): boolean {
  if (!nomeTitular) return true // sem nome cadastrado não dá para conferir
  const sem = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
  const t = sem(texto)
  const partes = sem(nomeTitular).split(/\s+/).filter(Boolean)
  if (!partes.length) return true
  return t.includes(partes[0]) && t.includes(partes[partes.length - 1])
}
