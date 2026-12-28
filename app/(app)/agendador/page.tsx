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
import { Clock, Play, Save, RefreshCw, AlertTriangle } from 'lucide-react'

interface Config {
  ativo: boolean
  dias_semana: string
  hora_inicio: string
  hora_fim: string
  intervalo_min: number
  repescagem_ate: string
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
  habilitadoNoAmbiente: boolean
  rodando: boolean
  dentroDaJanela: boolean
  tipoJanela: 'noite' | 'repescagem' | null
  ultimaExecucao: string | null
  ultimaOrigem: string | null
  ultimoResumo: ItemResumo[] | null
}

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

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

  function toggleDia(d: number) {
    if (!cfg) return
    const set = new Set(cfg.dias_semana.split(',').filter(Boolean).map(Number))
    if (set.has(d)) set.delete(d); else set.add(d)
    setCfg({ ...cfg, dias_semana: [...set].sort().join(',') })
  }

  async function salvar() {
    if (!cfg) return
    setSalvando(true)
    try {
      const r = await fetch('/api/agendador', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cfg),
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

  const diasSel = new Set(cfg.dias_semana.split(',').filter(Boolean).map(Number))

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
                  ? <Badge variant="success">Na janela ({status.tipoJanela})</Badge>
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
          <CardTitle className="text-base">Agendamento</CardTitle>
          <CardDescription>Horários de Brasília. Substitui o cron do servidor Linux.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setCfg({ ...cfg, ativo: true })}
              className={`flex-1 h-10 rounded-lg text-sm font-semibold border ${cfg.ativo ? 'bg-green-500 border-green-600 text-white' : 'bg-white border-gray-300 text-gray-500'}`}
            >Ligado</button>
            <button
              type="button"
              onClick={() => setCfg({ ...cfg, ativo: false })}
              className={`flex-1 h-10 rounded-lg text-sm font-semibold border ${!cfg.ativo ? 'bg-gray-200 border-gray-400 text-gray-700' : 'bg-white border-gray-300 text-gray-500'}`}
            >Desligado</button>
          </div>

          <div className="space-y-1.5">
            <Label>Dias da semana</Label>
            <div className="flex gap-1.5 flex-wrap">
              {DIAS.map((d, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => toggleDia(i)}
                  className={`w-12 h-9 rounded-lg text-sm font-semibold border ${diasSel.has(i) ? 'bg-blue-600 border-blue-700 text-white' : 'bg-white border-gray-300 text-gray-500'}`}
                >{d}</button>
              ))}
            </div>
            <p className="text-xs text-gray-400">
              Cada grupo continua respeitando o próprio &quot;Dias Sorteio&quot; do Agendamento de Conferência.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <Label>Início</Label>
              <Input type="time" value={cfg.hora_inicio} onChange={e => setCfg({ ...cfg, hora_inicio: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Fim</Label>
              <Input type="time" value={cfg.hora_fim} onChange={e => setCfg({ ...cfg, hora_fim: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Repetir a cada (min)</Label>
              <Input type="number" min={1} max={180} value={cfg.intervalo_min}
                onChange={e => setCfg({ ...cfg, intervalo_min: parseInt(e.target.value, 10) || 0 })} />
            </div>
            <div className="space-y-1.5">
              <Label>Repescagem até</Label>
              <Input type="time" value={cfg.repescagem_ate} onChange={e => setCfg({ ...cfg, repescagem_ate: e.target.value })} />
            </div>
          </div>
          <p className="text-xs text-gray-400">
            Repescagem: se o resultado oficial não sair até o fim da janela, a plataforma continua tentando o sorteio da
            noite anterior na manhã seguinte, da meia-noite até esse horário. Deixe vazio para desligar.
          </p>

          <Button onClick={salvar} loading={salvando}>
            <Save className="h-4 w-4" /> Salvar agendamento
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
