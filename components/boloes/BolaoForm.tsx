'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Layers, Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Aviso } from '@/components/ui/pagina'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatBRL } from '@/lib/utils'
import { MODALIDADE_CONFIG, type Bolao, type Modalidade } from '@/types'

const MODALIDADES: Modalidade[] = ['Lotofácil', 'Mega-Sena', 'Quina', 'Dupla Sena']

export interface DadosBolao {
  modalidade: Modalidade
  concurso: string
  data_sorteio: string
  hora_sorteio: string | null
  apostas_ate: string | null
  valor_premio_inicial: number
  valor_cota: number
  qtd_jogos: number
  qtd_numeros: number
  descricao: string | null
}

const reais = (v: number | null | undefined) =>
  v ? Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''

/** timestamptz → valor de datetime-local, no horário de Brasília. */
const paraCampo = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 16).replace(' ', 'T') : ''

/** Formulário de criação e de edição. Na edição, concurso e descrição são só leitura. Com jogos registrados, trava o que afetaria jogos e cobranças. */
export function BolaoForm({ bolao, totalJogos = 0, onSalvar }: {
  bolao?: Bolao; totalJogos?: number; onSalvar: (dados: DadosBolao) => Promise<void>
}) {
  const [erro, setErro] = useState('')
  const [loading, setLoading] = useState(false)
  const travado = totalJogos > 0
  const [form, setForm] = useState({
    modalidade: (bolao?.modalidade ?? '') as Modalidade | '',
    concurso: String(bolao?.concurso ?? ''),
    data_sorteio: bolao?.data_sorteio?.slice(0, 10) ?? '',
    hora_sorteio: bolao?.hora_sorteio?.slice(0, 5) ?? '',
    apostas_ate: paraCampo(bolao?.apostas_ate),
    valor_premio_inicial: reais(bolao?.valor_premio_inicial),
    valor_cota: reais(bolao?.valor_cota),
    descricao: bolao?.descricao ?? '',
    qtd_jogos: String(bolao?.qtd_jogos ?? 1),
    qtd_numeros: bolao ? String(bolao.qtd_numeros ?? MODALIDADE_CONFIG[bolao.modalidade].minQtd) : '',
  })

  function set(field: string, value: string) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  // Máscara BRL: converte dígitos digitados em "1.234.567,89"
  function handlePremioBRL(raw: string) {
    const digits = raw.replace(/\D/g, '')
    if (!digits) { set('valor_premio_inicial', ''); return }
    const num = parseInt(digits, 10) / 100
    const formatted = num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    set('valor_premio_inicial', formatted)
  }

  function handleCotaBRL(raw: string) {
    const digits = raw.replace(/\D/g, '')
    if (!digits) { set('valor_cota', ''); return }
    const num = parseInt(digits, 10) / 100
    const formatted = num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    set('valor_cota', formatted)
  }

  // Converte "1.234.567,89" → número para salvar no banco
  function premioNumerico(): number {
    return parseFloat(
      (form.valor_premio_inicial || '0').replace(/\./g, '').replace(',', '.')
    ) || 0
  }

  function cotaNumerica(): number {
    return parseFloat(
      (form.valor_cota || '0').replace(/\./g, '').replace(',', '.')
    ) || 0
  }

  function handleModalidade(modalidade: Modalidade) {
    const minQtd = MODALIDADE_CONFIG[modalidade].minQtd
    setForm(prev => ({
      ...prev,
      modalidade,
      qtd_numeros: String(minQtd),
    }))
  }

  const quantidadesDisponiveis = form.modalidade
    ? MODALIDADE_CONFIG[form.modalidade as Modalidade].quantidades
    : []

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    if (!form.modalidade) { setErro('Selecione a modalidade'); return }
    if (!form.concurso.trim()) { setErro('Informe o número do concurso'); return }
    if (!form.data_sorteio) { setErro('Informe a data do sorteio'); return }
    if (!form.valor_cota || cotaNumerica() <= 0) { setErro('Informe o valor da cota'); return }
    if (!form.qtd_numeros) { setErro('Informe a quantidade de números por jogo'); return }
    if (!form.qtd_jogos || Number(form.qtd_jogos) < 1) { setErro('Informe a quantidade de jogos'); return }

    setLoading(true)
    try {
      await onSalvar({
        modalidade: form.modalidade,
        concurso: form.concurso.trim(),
        data_sorteio: form.data_sorteio,
        hora_sorteio: form.hora_sorteio || null,
        // datetime-local (horário de Brasília) → timestamptz; vazio = 1h antes do sorteio
        apostas_ate: form.apostas_ate ? new Date(`${form.apostas_ate}:00-03:00`).toISOString() : null,
        valor_premio_inicial: premioNumerico(),
        valor_cota: cotaNumerica(),
        qtd_jogos: Number(form.qtd_jogos),
        qtd_numeros: Number(form.qtd_numeros),
        descricao: form.descricao.trim() || null,
      })
    } catch (err: unknown) {
      setErro((err as Error).message || 'Erro ao salvar o bolão')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card>
      <CardContent className="pt-4 sm:pt-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          {travado && (
            <Aviso icone={Lock}>
              Este bolão já tem {totalJogos} {totalJogos === 1 ? 'jogo registrado' : 'jogos registrados'}. Modalidade, números por jogo, jogos por participante e valor da cota não podem mais mudar.
            </Aviso>
          )}

          {/* Modalidade + Concurso */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Modalidade *</Label>
              <Select value={form.modalidade} onValueChange={v => handleModalidade(v as Modalidade)} disabled={travado}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a modalidade" />
                </SelectTrigger>
                <SelectContent>
                  {MODALIDADES.map(m => (
                    <SelectItem key={m} value={m}>{m}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Número do Concurso *</Label>
              <Input
                placeholder="ex: 3200"
                value={form.concurso}
                disabled={!!bolao}
                onChange={e => set('concurso', e.target.value)}
              />
            </div>
          </div>

          {/* Configuração dos jogos */}
          <div className="rounded-xl bg-slate-50 p-4 space-y-4">
            <p className="text-sm font-semibold text-slate-700">Configuração dos Jogos</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Números por jogo *</Label>
                <Select
                  value={form.qtd_numeros}
                  onValueChange={v => { if (v) set('qtd_numeros', v) }} // o Select devolve '' quando valor e opções mudam juntos
                  disabled={travado || !form.modalidade}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={form.modalidade ? 'Selecione' : 'Selecione a modalidade antes'} />
                  </SelectTrigger>
                  <SelectContent>
                    {quantidadesDisponiveis.map(q => (
                      <SelectItem key={q} value={String(q)}>
                        {q} números {q === MODALIDADE_CONFIG[form.modalidade as Modalidade]?.minQtd ? '(mínimo)' : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-slate-400">Quantidade de números em cada aposta</p>
              </div>

              <div className="space-y-1.5">
                <Label>Jogos por participante *</Label>
                <Input
                  type="number"
                  min="1"
                  max="50"
                  placeholder="ex: 6"
                  value={form.qtd_jogos}
                    disabled={travado}
                  onChange={e => set('qtd_jogos', e.target.value)}
                />
                <p className="text-xs text-slate-400">Máximo de jogos por pessoa</p>
              </div>
            </div>

            {form.qtd_numeros && form.qtd_jogos && (
              <div className="text-xs text-blue-700 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                Cada participante poderá incluir até <strong>{form.qtd_jogos} jogo{Number(form.qtd_jogos) > 1 ? 's' : ''}</strong> de <strong>{form.qtd_numeros} números</strong> — sem possibilidade de alterar na hora de incluir.
              </div>
            )}
          </div>

          {/* Data e Hora do sorteio */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Data do Sorteio *</Label>
              <Input
                type="date"
                value={form.data_sorteio}
                onChange={e => set('data_sorteio', e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Horário do Sorteio</Label>
              <Input
                type="time"
                value={form.hora_sorteio}
                onChange={e => set('hora_sorteio', e.target.value)}
              />
              <p className="text-xs text-slate-400">Opcional — ex: 20:00</p>
            </div>
          </div>

          {/* Prazo das apostas */}
          <div className="space-y-1.5">
            <Label>Apostas até</Label>
            <Input
              type="datetime-local"
              value={form.apostas_ate}
              onChange={e => set('apostas_ate', e.target.value)}
            />
            <p className="text-xs text-slate-400">
              Até quando os participantes podem entrar pelo WhatsApp e registrar jogos (horário de Brasília).
              Vazio = 1 hora antes do sorteio.
            </p>
          </div>

          {/* Valores */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Prêmio Estimado</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500 pointer-events-none">R$</span>
                <Input
                  inputMode="numeric"
                  placeholder="0,00"
                  value={form.valor_premio_inicial}
                  onChange={e => handlePremioBRL(e.target.value)}
                  className="pl-9"
                />
              </div>
              <p className="text-xs text-slate-400">Prêmio principal estimado da modalidade</p>
            </div>

            <div className="space-y-1.5">
              <Label>Valor da Cota *</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500 pointer-events-none">R$</span>
                <Input
                  inputMode="numeric"
                  placeholder="0,00"
                  value={form.valor_cota}
                  disabled={travado}
                  onChange={e => handleCotaBRL(e.target.value)}
                  className="pl-9"
                />
              </div>
              <p className="text-xs text-slate-400">Quanto cada participante paga</p>
            </div>
          </div>

          {/* Descrição */}
          <div className="space-y-1.5">
            <Label>Descrição (opcional)</Label>
            <Input
              placeholder="ex: Bolão da empresa - Lotofácil 3200"
              value={form.descricao}
              disabled={!!bolao}
              onChange={e => set('descricao', e.target.value)}
            />
          </div>

          {/* Resumo */}
          {form.modalidade && form.valor_cota && form.qtd_numeros && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-800">
              <strong>Resumo:</strong> Bolão {form.modalidade}
              {form.concurso && ` · Concurso #${form.concurso}`}
              {form.data_sorteio && ` · Sorteio ${new Date(form.data_sorteio + 'T12:00:00').toLocaleDateString('pt-BR')}`}
              {` · ${form.qtd_jogos} jogo${Number(form.qtd_jogos) > 1 ? 's' : ''} de ${form.qtd_numeros} números`}
              {form.valor_cota && ` · ${formatBRL(cotaNumerica())} por cota`}
            </div>
          )}

          {erro && <div role="alert"><Aviso tipo="erro">{erro}</Aviso></div>}

          <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:justify-end">
            <Button type="submit" loading={loading} size="lg" className="sm:order-2">
              <Layers className="h-4 w-4" />
              {bolao ? 'Salvar alterações' : 'Criar Bolão'}
            </Button>
            <Button asChild variant="outline" size="lg"><Link href="/boloes">Cancelar</Link></Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
