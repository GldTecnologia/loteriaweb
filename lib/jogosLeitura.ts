import type { SessaoServidor } from './sessaoServer'

// A chave PIX do participante nunca sai do servidor: nenhuma tela a mostra
export const CAMPOS_JOGO = 'id, bolao_id, user_id, participante, sequencia, aposta, quantidade, modalidade, telefone, '
  + 'codigo_autenticacao, status_pagamento, data, '
  + 'bolao:boloes(id, modalidade, concurso, data_sorteio, hora_sorteio, apostas_ate, valor_premio_inicial, valor_cota, qtd_jogos, qtd_numeros, status, descricao, created_at)'

export interface LinhaJogo {
  id: number; bolao_id: number | null; user_id: string | null; participante: string; sequencia: string
  telefone: string | null; codigo_autenticacao: string | null
}

/** O telefone só vai para o administrador e para quem registrou o jogo. */
export function paraTela<T extends LinhaJogo>(j: T, s: SessaoServidor) {
  const { user_id, telefone, ...resto } = j
  const proprio = s.tipo === 'participante' ? !!s.telefone && telefone === s.telefone : user_id === s.userId
  return { ...resto, telefone: s.admin || proprio ? telefone : null }
}

/** Mesmo participante, sem diferenciar maiúsculas nem espaços nas pontas. */
export const mesmoNome = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase()
