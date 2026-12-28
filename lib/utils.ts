import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
}

export function formatDate(dateStr: string): string {
  if (!dateStr) return ''
  // Data pura do banco ("2027-01-01"): formata direto, sem fuso.
  // new Date("2027-01-01") é meia-noite UTC → no Brasil (UTC-3) virava 31/12.
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  // Timestamp com hora: sempre no horário de Brasília (igual no navegador e no servidor)
  return new Date(dateStr).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function pad3(n: number): string {
  return String(n).padStart(3, '0')
}

export function numerosToString(numeros: number[]): string {
  return [...numeros].sort((a, b) => a - b).map(n => pad2(n)).join(', ')
}

/** Converte a string "01, 02, 03" da tabela jogos para array de numbers */
export function apostaToNumeros(aposta: string): number[] {
  return (aposta || '').split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n))
}

/** Converte array de numbers para o formato da tabela: "01, 02, 03" */
export function numerosToAposta(numeros: number[]): string {
  return [...numeros].sort((a, b) => a - b).map(n => pad2(n)).join(', ')
}

// ─── Pagamento ────────────────────────────────────────────────────────────────
// Usado pelo QR Code (site) e pelo robô do WhatsApp: os dois precisam calcular igual.

/** txid do PIX = codigo_autenticacao sem hífens, 25 chars. Aparece no comprovante do banco. */
export function txidDoCodigo(codigo: string): string {
  return (codigo || '').replace(/-/g, '').toUpperCase().slice(0, 25)
}

/** Cada participante paga 1 cota, independente de quantos jogos tenha (mesma regra do dashboard). */
export function valorLote(valorCota: number, participantesDistintos: number): number {
  return Math.round(Number(valorCota || 0) * Math.max(1, participantesDistintos) * 100) / 100
}

/** Telefone só com dígitos e DDI 55 (ex.: 5511999999999). null se inválido. */
export function normalizarTelefone(raw: string): string | null {
  let d = (raw || '').replace(/\D/g, '')
  if (d.length === 10 || d.length === 11) d = '55' + d
  if (!(d.length === 12 || d.length === 13) || !d.startsWith('55')) return null
  const ddd = parseInt(d.slice(2, 4), 10)
  if (ddd < 11 || ddd > 99) return null
  return d
}
