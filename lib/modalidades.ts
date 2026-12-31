// lib/modalidades.ts — cor de identificação de cada modalidade nas telas
export const COR_MODALIDADE: Record<string, string> = {
  'Lotofácil':  '#930089',
  'Mega-Sena':  '#168057',
  'Quina':      '#260085',
  'Dupla Sena': '#A61324',
}

export const corModalidade = (modalidade?: string | null) => COR_MODALIDADE[modalidade ?? ''] ?? '#475569'
