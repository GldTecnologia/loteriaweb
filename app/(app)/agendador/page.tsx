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
import { Aviso, Carregando, DiasSemana, EtiquetaModalidade, Interruptor, PageHeader } from '@/components/ui/pagina'
import { isAdminEmail } from '@/lib/auth'
import { Clock, Play, Save, RefreshCw, Plus, Trash2 } from 'lucide-react'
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
    return <Carregando />
  }

  const repetidos = diasRepetidos()

  return (
    <div className="space-y-6">
      <PageHeader
        icone={Clock}
        titulo="Agendador da conferência"
        descricao={<>A plataforma verifica os resultados sozinha dentro da janela abaixo e repete até a Caixa publicar o resultado <strong>oficial</strong> (dezenas e rateio). O especial só é excluído depois disso.</>}
      />

      {!status.tabelaExiste && (
        <Aviso>
          Rode o arquivo <code>MIGRATION_AGENDADOR.sql</code> no Supabase para salvar a configuração. Até lá vale o padrão.
        </Aviso>
      )}
      {status.tabelaExiste && !status.colunaAgendamentos && (
        <Aviso>
          <span>Para salvar vários agendamentos, rode no Supabase:{' '}
            <code>alter table public.agendador_conferencia add column if not exists agendamentos jsonb;</code></span>
        </Aviso>
      )}
      {!status.habilitadoNoAmbiente && (
        <Aviso tipo="neutro">
          Agendador desligado neste ambiente (só roda em produção). &quot;Executar agora&quot; funciona normalmente.
        </Aviso>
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
              <Button variant="outline" size="icon" title="Atualizar" aria-label="Atualizar" onClick={() => carregar(false)}>
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {status.ultimoResumo?.length ? (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="tabela">
                <thead>
                  <tr>
                    <th>Grupo</th>
                    <th>Modalidade</th>
                    <th>Concurso</th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {status.ultimoResumo.map((i, k) => (
                    <tr key={k}>
                      <td className="titulo font-medium text-slate-900">{i.grupo}</td>
                      <td data-rotulo="Modalidade"><EtiquetaModalidade modalidade={i.modalidade} /></td>
                      <td data-rotulo="Concurso" className="tabular-nums text-slate-600">{i.concurso ?? '—'}</td>
                      <td data-rotulo="Situação">
                        <span className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 sm:justify-start">
                          <Badge variant={SITUACAO[i.situacao]?.variant ?? 'secondary'}>{SITUACAO[i.situacao]?.texto ?? i.situacao}</Badge>
                          {i.detalhe && <span className="text-xs text-slate-500">{i.detalhe}</span>}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-400">Sem execuções registradas.</p>
          )}
          <div className="flex gap-2 flex-wrap">
            <Button onClick={() => executar('hoje')} loading={executando}>
              <Play className="h-4 w-4" /> Executar agora
            </Button>
            <Button variant="outline" onClick={() => executar('ontem')} loading={executando}>
              <Play className="h-4 w-4" /> Executar como ontem
            </Button>
          </div>
          <p className="text-xs text-slate-400">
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
            <Interruptor ligado={cfg.ativo} onChange={v => setCfg({ ...cfg, ativo: v })} rotulo={cfg.ativo ? 'Agendador ligado' : 'Agendador desligado'} />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {cfg.agendamentos.map(a => {
            const dias = new Set(a.dias_semana.split(',').filter(Boolean).map(Number))
            return (
              <div key={a.id} className={`space-y-4 rounded-xl border p-4 ${a.ativo ? 'border-slate-200' : 'border-slate-200 bg-slate-50'}`}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <Input
                    aria-label="Nome do agendamento"
                    className="min-w-0 flex-1 basis-full font-medium sm:basis-0"
                    placeholder={a.dias_semana ? descreverDias(a.dias_semana) : 'Nome (ex: Seg a Qui)'}
                    value={a.nome}
                    onChange={e => alterar(a.id, { nome: e.target.value })}
                  />
                  <Interruptor ligado={a.ativo} onChange={v => alterar(a.id, { ativo: v })} rotulo={a.ativo ? 'Ativo' : 'Inativo'} />
                  <Button variant="outline" size="icon" onClick={() => remover(a.id)} title="Remover agendamento" aria-label="Remover agendamento" className="ml-auto sm:ml-0"
                    disabled={cfg.agendamentos.length === 1}>
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>

                <DiasSemana nomes={NOMES_DIAS} marcados={dias} onAlternar={d => toggleDia(a, d)} />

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

                <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer w-fit">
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
            <Aviso>
              {repetidos.join(', ')} aparece(m) em mais de um agendamento ativo. Vale o primeiro da lista cuja janela estiver aberta.
            </Aviso>
          )}

          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" onClick={adicionar}>
              <Plus className="h-4 w-4" /> Adicionar agendamento
            </Button>
            <Button onClick={salvar} loading={salvando}>
              <Save className="h-4 w-4" /> Salvar agendamentos
            </Button>
          </div>

          <p className="text-xs text-slate-400">
            Repescagem: se o resultado oficial não sair até o fim da janela, a plataforma continua tentando na manhã
            seguinte, da meia-noite até esse horário. Deixe vazio para desligar. Cada grupo continua respeitando o
            próprio &quot;Dias Sorteio&quot; do Agendamento de Conferência.
          </p>
          <p className="text-xs text-slate-400">
            Feriados: marcado, a conferência roda normalmente quando houver sorteio no feriado; desmarcado, os grupos
            normais são pulados nesse dia. Jogos especiais são sempre conferidos.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
