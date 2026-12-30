'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/components/ui/toast'
import { isAdminEmail } from '@/lib/auth'
import { Clock, Play, Save, RefreshCw, AlertTriangle, Plus, Trash2 } from 'lucide-react'
import { descreverDias, NOMES_DIAS } from '@/lib/agendadorJanela'

interface Agendamento {
  id: string
  nome: string
  ativo: boolean
  dias_semana: string
  hora_inicio: string
  hora_fim: string
  intervalo_min: number
  repescagem_ate: string
  conferir_feriados?: boolean
}

interface Config {
  ativo: boolean
  agendamentos: Agendamento[]
}

interface ItemResumo {
  modalidade: string
  grupo: string
  concurso: number | null
  situacao: 'conferido' | 'sem_resultado' | 'aguardando_rateio' | 'nao_e_dia' | 'feriado' | 'ignorado' | 'erro'
  detalhe?: string
}

interface Status {
  config: Config
  tabelaExiste: boolean
  colunaAgendamentos: boolean
  habilitadoNoAmbiente: boolean
  agendamentoAtual: string | null
  rodando: boolean
  dentroDaJanela: boolean
  tipoJanela: 'janela' | 'repescagem' | null
  ultimaExecucao: string | null
  ultimaOrigem: string | null
  ultimoResumo: ItemResumo[] | null
}


const SITUACAO: Record<ItemResumo['situacao'], { texto: string; variant: 'success' | 'warning' | 'destructive' | 'secondary' | 'default' }> = {
  conferido:         { texto: 'Conferido',                 variant: 'success' },
  sem_resultado:     { texto: 'Aguardando resultado',      variant: 'warning' },
  aguardando_rateio: { texto: 'Aguardando rateio oficial', variant: 'warning' },
  nao_e_dia:         { texto: 'Não é dia',                 variant: 'secondary' },
  feriado:           { texto: 'Feriado',                   variant: 'secondary' },
  ignorado:          { texto: 'Ignorado',                  variant: 'secondary' },
  erro:              { texto: 'Erro',                      variant: 'destructive' },
}

export default function AgendadorPage() {
  const router = useRouter()
  const { toast } = useToast()
  const [status, setStatus] = useState<Status | null>(null)
  const [cfg, setCfg] = useState<Config | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [executando, setExecutando] = useState(false)

  useEffect(() => {
    createClient().auth.getUser().then(({ data }) => {
      if (!isAdminEmail(data.user?.email)) router.replace('/dashboard')
    })
  }, [router])

  const carregar = useCallback(async (atualizarForm: boolean) => {
    const r = await fetch('/api/agendador')
    if (!r.ok) return
    const s = await r.json() as Status
    setStatus(s)
    if (atualizarForm) setCfg(s.config)
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    carregar(true)
    const t = setInterval(() => carregar(false), 30_000)
    return () => clearInterval(t)
  }, [carregar])

  function alterar(id: string, campos: Partial<Agendamento>) {
    if (!cfg) return
    setCfg({ ...cfg, agendamentos: cfg.agendamentos.map(a => a.id === id ? { ...a, ...campos } : a) })
  }

  function toggleDia(a: Agendamento, d: number) {
    const set = new Set(a.dias_semana.split(',').filter(Boolean).map(Number))
    if (set.has(d)) set.delete(d); else set.add(d)
    alterar(a.id, { dias_semana: [...set].sort().join(',') })
  }

  function adicionar() {
    if (!cfg) return
    const novo: Agendamento = {
      id: `ag${Date.now()}`, nome: '', ativo: true, dias_semana: '',
      hora_inicio: '21:30', hora_fim: '23:59', intervalo_min: 10, repescagem_ate: '12:00',
      conferir_feriados: false,
    }
    setCfg({ ...cfg, agendamentos: [...cfg.agendamentos, novo] })
  }

  function remover(id: string) {
    if (!cfg) return
    setCfg({ ...cfg, agendamentos: cfg.agendamentos.filter(a => a.id !== id) })
  }

  // Dias marcados em mais de um agendamento (aviso, não bloqueia)
  function diasRepetidos(): string[] {
    if (!cfg) return []
    const cont = new Map<number, number>()
    for (const a of cfg.agendamentos.filter(x => x.ativo))
      for (const d of new Set(a.dias_semana.split(',').filter(Boolean).map(Number))) cont.set(d, (cont.get(d) || 0) + 1)
    return [...cont].filter(([, n]) => n > 1).map(([d]) => NOMES_DIAS[d])
  }

  async function salvar() {
    if (!cfg) return
    setSalvando(true)
    try {
      const comNome = { ...cfg, agendamentos: cfg.agendamentos.map(a => ({ ...a, nome: a.nome.trim() || descreverDias(a.dias_semana) })) }
      const r = await fetch('/api/agendador', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(comNome),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.erro || 'Erro ao salvar')
      toast('Agendamento salvo!', 'success')
      await carregar(true)
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setSalvando(false)
    }
  }

  async function executar(referencia: 'hoje' | 'ontem') {
    setExecutando(true)
    try {
      const r = await fetch('/api/agendador', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ referencia }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.erro || 'Erro ao executar')
      toast('Conferência executada', 'success')
      await carregar(false)
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setExecutando(false)
    }
  }

  if (!status || !cfg) {
    return <div className="text-center py-16 text-gray-400">Carregando...</div>
  }

  const repetidos = diasRepetidos()

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Clock className="h-6 w-6 text-blue-700" />
          Agendador da Conferência
        </h1>
        <p className="text-gray-500 mt-1 text-sm">
          A plataforma verifica os resultados sozinha dentro da janela abaixo e repete até a Caixa publicar o
          resultado <strong>oficial</strong> (dezenas + rateio). O especial só é excluído depois disso.
        </p>
      </div>

      {!status.tabelaExiste && (
        <div className="flex gap-2 rounded-lg border border-yellow-300 bg-yellow-50 p-3 text-sm text-yellow-800">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          Rode o arquivo <code>MIGRATION_AGENDADOR.sql</code> no Supabase para salvar a configuração. Até lá vale o padrão.
        </div>
      )}
      {status.tabelaExiste && !status.colunaAgendamentos && (
        <div className="flex gap-2 rounded-lg border border-yellow-300 bg-yellow-50 p-3 text-sm text-yellow-800">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>Para salvar vários agendamentos, rode no Supabase:{' '}
            <code>alter table public.agendador_conferencia add column if not exists agendamentos jsonb;</code></span>
        </div>
      )}
      {!status.habilitadoNoAmbiente && (
        <div className="flex gap-2 rounded-lg border border-gray-300 bg-gray-50 p-3 text-sm text-gray-700">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          Agendador desligado neste ambiente (só roda em produção). &quot;Executar agora&quot; funciona normalmente.
        </div>
      )}

      {/* Status */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <CardTitle className="text-base">Situação</CardTitle>
              <CardDescription>
                Última execução:{' '}
                {status.ultimaExecucao
                  ? `${new Date(status.ultimaExecucao).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })} (${status.ultimaOrigem})`
                  : 'nenhuma ainda'}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              {status.rodando
                ? <Badge variant="default">Conferindo agora…</Badge>
                : status.dentroDaJanela
                  ? <Badge variant="success">Na janela: {status.agendamentoAtual} ({status.tipoJanela})</Badge>
                  : <Badge variant="secondary">Fora da janela</Badge>}
              <Button variant="outline" size="sm" onClick={() => carregar(false)}>
                <RefreshCw className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {status.ultimoResumo?.length ? (
            <div className="overflow-x-auto rounded-xl border border-gray-200">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-xs text-gray-600">
                    <th className="text-left px-3 py-2">Grupo</th>
                    <th className="text-left px-3 py-2">Modalidade</th>
                    <th className="text-left px-3 py-2">Concurso</th>
                    <th className="text-left px-3 py-2">Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {status.ultimoResumo.map((i, k) => (
                    <tr key={k} className="border-b border-gray-100">
                      <td className="px-3 py-2 font-medium">{i.grupo}</td>
                      <td className="px-3 py-2 text-gray-600">{i.modalidade}</td>
                      <td className="px-3 py-2 font-mono text-gray-600">{i.concurso ?? '—'}</td>
                      <td className="px-3 py-2">
                        <Badge variant={SITUACAO[i.situacao]?.variant ?? 'secondary'}>{SITUACAO[i.situacao]?.texto ?? i.situacao}</Badge>
                        {i.detalhe && <span className="text-xs text-gray-400 ml-2">{i.detalhe}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-gray-400">Sem execuções registradas.</p>
          )}
          <div className="flex gap-2 flex-wrap">
            <Button onClick={() => executar('hoje')} loading={executando}>
              <Play className="h-4 w-4" /> Executar agora
            </Button>
            <Button variant="outline" onClick={() => executar('ontem')} loading={executando}>
              <Play className="h-4 w-4" /> Executar como ontem
            </Button>
          </div>
          <p className="text-xs text-gray-400">
            &quot;Executar como ontem&quot; confere os grupos cujo dia de conferência foi ontem (útil quando o resultado atrasou).
          </p>
        </CardContent>
      </Card>

      {/* Configuração */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <CardTitle className="text-base">Agendamentos</CardTitle>
              <CardDescription>Horários de Brasília. Cada agendamento tem seus próprios dias e horários.</CardDescription>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCfg({ ...cfg, ativo: true })}
                className={`px-4 h-9 rounded-lg text-sm font-semibold border ${cfg.ativo ? 'bg-green-500 border-green-600 text-white' : 'bg-white border-gray-300 text-gray-500'}`}
              >Ligado</button>
              <button
                type="button"
                onClick={() => setCfg({ ...cfg, ativo: false })}
                className={`px-4 h-9 rounded-lg text-sm font-semibold border ${!cfg.ativo ? 'bg-gray-200 border-gray-400 text-gray-700' : 'bg-white border-gray-300 text-gray-500'}`}
              >Desligado</button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {cfg.agendamentos.map(a => {
            const dias = new Set(a.dias_semana.split(',').filter(Boolean).map(Number))
            return (
              <div key={a.id} className={`rounded-xl border p-4 space-y-3 ${a.ativo ? 'border-blue-200 bg-blue-50/30' : 'border-gray-200 bg-gray-50 opacity-70'}`}>
                <div className="flex items-center gap-2">
                  <Input
                    className="flex-1 font-semibold"
                    placeholder={a.dias_semana ? descreverDias(a.dias_semana) : 'Nome (ex: Seg a Qui)'}
                    value={a.nome}
                    onChange={e => alterar(a.id, { nome: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() => alterar(a.id, { ativo: !a.ativo })}
                    className={`px-3 h-10 rounded-lg text-xs font-semibold border ${a.ativo ? 'bg-green-100 border-green-300 text-green-800' : 'bg-white border-gray-300 text-gray-500'}`}
                  >{a.ativo ? 'Ativo' : 'Inativo'}</button>
                  <Button variant="outline" size="icon" onClick={() => remover(a.id)} title="Remover agendamento"
                    disabled={cfg.agendamentos.length === 1}>
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>

                <div className="flex gap-1.5 flex-wrap">
                  {NOMES_DIAS.map((d, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => toggleDia(a, i)}
                      className={`w-12 h-9 rounded-lg text-sm font-semibold border ${dias.has(i) ? 'bg-blue-600 border-blue-700 text-white' : 'bg-white border-gray-300 text-gray-500'}`}
                    >{d}</button>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Início</Label>
                    <Input type="time" value={a.hora_inicio} onChange={e => alterar(a.id, { hora_inicio: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Fim</Label>
                    <Input type="time" value={a.hora_fim} onChange={e => alterar(a.id, { hora_fim: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Repetir a cada (min)</Label>
                    <Input type="number" min={1} max={180} value={a.intervalo_min}
                      onChange={e => alterar(a.id, { intervalo_min: parseInt(e.target.value, 10) || 0 })} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Repescagem até</Label>
                    <Input type="time" value={a.repescagem_ate} onChange={e => alterar(a.id, { repescagem_ate: e.target.value })} />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer w-fit">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-blue-600"
                    checked={!!a.conferir_feriados}
                    onChange={e => alterar(a.id, { conferir_feriados: e.target.checked })}
                  />
                  Conferir também em feriados nacionais
                </label>
              </div>
            )
          })}

          {repetidos.length > 0 && (
            <p className="text-xs text-yellow-700">
              ⚠️ {repetidos.join(', ')} aparece(m) em mais de um agendamento ativo — vale o primeiro da lista cuja janela estiver aberta.
            </p>
          )}

          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" onClick={adicionar}>
              <Plus className="h-4 w-4" /> Adicionar agendamento
            </Button>
            <Button onClick={salvar} loading={salvando}>
              <Save className="h-4 w-4" /> Salvar agendamentos
            </Button>
          </div>

          <p className="text-xs text-gray-400">
            Repescagem: se o resultado oficial não sair até o fim da janela, a plataforma continua tentando na manhã
            seguinte, da meia-noite até esse horário. Deixe vazio para desligar. Cada grupo continua respeitando o
            próprio &quot;Dias Sorteio&quot; do Agendamento de Conferência.
          </p>
          <p className="text-xs text-gray-400">
            Feriados: marcado, a conferência roda normalmente quando houver sorteio no feriado; desmarcado, os grupos
            normais são pulados nesse dia. Jogos especiais são sempre conferidos.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
