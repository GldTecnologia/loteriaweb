// lib/validarBolao.ts — regras do formulário de bolão, conferidas no servidor
import { ErroApi } from './erroApi'
import { MODALIDADE_CONFIG, type Modalidade } from '@/types'

const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/** Dados do bolão que podem mudar depois de criado. */
export function validarBolao(c: Record<string, unknown>) {
  const modalidade = texto(c.modalidade) as Modalidade
  const config = Object.hasOwn(MODALIDADE_CONFIG, modalidade) ? MODALIDADE_CONFIG[modalidade] : null
  if (!config) throw new ErroApi('Selecione a modalidade')

  const data_sorteio = texto(c.data_sorteio)
  const dia = new Date(`${data_sorteio}T12:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data_sorteio) || isNaN(dia.getTime()) || dia.toISOString().slice(0, 10) !== data_sorteio) {
    throw new ErroApi('Informe a data do sorteio')
  }
  const hora_sorteio = texto(c.hora_sorteio) || null
  if (hora_sorteio && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora_sorteio)) throw new ErroApi('Horário do sorteio inválido')

  let apostas_ate: string | null = null
  if (texto(c.apostas_ate)) {
    const prazo = new Date(texto(c.apostas_ate))
    if (isNaN(prazo.getTime())) throw new ErroApi('Prazo das apostas inválido')
    if (prazo > new Date(`${data_sorteio}T${hora_sorteio ?? '23:59'}:00-03:00`)) {
      throw new ErroApi('O prazo das apostas não pode ser depois do sorteio')
    }
    apostas_ate = prazo.toISOString()
  }

  const dinheiro = (v: unknown, max: number) => (typeof v === 'number' && v >= 0 && v < max ? Math.round(v * 100) / 100 : null)
  const valor_cota = dinheiro(c.valor_cota, 1e8)
  if (!valor_cota) throw new ErroApi('Informe o valor da cota')
  const valor_premio_inicial = dinheiro(c.valor_premio_inicial, 1e10)
  if (valor_premio_inicial === null) throw new ErroApi('Prêmio estimado inválido')

  const qtd_numeros = Number(c.qtd_numeros)
  if (!config.quantidades.includes(qtd_numeros)) throw new ErroApi('Informe a quantidade de números por jogo')
  const qtd_jogos = Number(c.qtd_jogos)
  if (!Number.isInteger(qtd_jogos) || qtd_jogos < 1 || qtd_jogos > 50) throw new ErroApi('Informe de 1 a 50 jogos por participante')

  return { modalidade, data_sorteio, hora_sorteio, apostas_ate, valor_cota, valor_premio_inicial, qtd_numeros, qtd_jogos }
}

/** Número do concurso e descrição: só na criação. */
export function validarIdentificacao(c: Record<string, unknown>) {
  const concurso = texto(c.concurso)
  if (!concurso || concurso.length > 20) throw new ErroApi('Informe o número do concurso')
  const descricao = texto(c.descricao) || null
  if (descricao && descricao.length > 200) throw new ErroApi('Descrição muito longa (máximo de 200 caracteres)')
  return { concurso, descricao }
}
