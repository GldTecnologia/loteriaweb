// lib/modalidades.ts — cor de identificação de cada modalidade nas telas
export const COR_MODALIDADE: Record<string, string> = {
  'Lotofácil':  '#930089',
  'Mega-Sena':  '#168057',
  'Quina':      '#290078',
  'Dupla Sena': '#AD102B',
}

const FUNDO_MODALIDADE: Record<string, string> = {
  'Lotofácil':  '#F9EDF9',
  'Mega-Sena':  '#EDF8F2',
  'Quina':      '#F0ECFA',
  'Dupla Sena': '#FCEEF1',
}

export const fundoModalidade = (modalidade?: string | null) => FUNDO_MODALIDADE[modalidade ?? ''] ?? '#F1F5F9'
export const corModalidade = (modalidade?: string | null) => COR_MODALIDADE[modalidade ?? ''] ?? '#475569'
