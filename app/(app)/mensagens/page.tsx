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
import { descreverDias, NOMES_DIAS } from '@/lib/agendadorJanela'
import { aplicarVariaveis, proximoEnvio, type GrupoWa, type MensagemAgendada } from '@/lib/mensagensHorario'
import { Megaphone, Plus, Save, Trash2, Pencil, Send, X, AlertTriangle, RefreshCw } from 'lucide-react'

interface Envio {
  id: string
  mensagem_id: string
  grupo: string
  slot: string
  status: 'enviando' | 'enviado' | 'erro'
  detalhe: string | null
  created_at: string
}

interface Dados {
  tabelaExiste: boolean
  conectado: boolean
  grupos: GrupoWa[]
  mensagens: MensagemAgendada[]
  envios: Envio[]
}

const NOVA: MensagemAgendada = {
  id: '', titulo: '', texto: '', grupos: [], tipo: 'semanal', dias_semana: '',
  data_fim: null, datas: [], horarios: ['09:00'], ativo: true,
}

const dataBR = (d: string) => d.split('-').reverse().join('/')
const dataHora = (d: Date | string) => new Date(d).toLocaleString('pt-BR', {
  timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short',
})

function quando(m: MensagemAgendada): string {
  const dias = m.tipo === 'datas'
    ? m.datas.map(dataBR).join(', ')
    : descreverDias(m.dias_semana) + (m.data_fim ? ` até ${dataBR(m.data_fim)}` : '')
  return `${dias} às ${m.horarios.join(', ')}`
}

export default function MensagensPage() {
  const router = useRouter()
  const { toast } = useToast()
  const [dados, setDados] = useState<Dados | null>(null)
  const [form, setForm] = useState<MensagemAgendada | null>(null)
  const [novaData, setNovaData] = useState('')
  const [ocupado, setOcupado] = useState<string | null>(null)

  useEffect(() => {
    createClient().auth.getUser().then(({ data }) => {
      if (!isAdminEmail(data.user?.email)) router.replace('/dashboard')
    })
  }, [router])

  const carregar = useCallback(async () => {
    const r = await fetch('/api/mensagens').catch(() => null)
    if (r?.ok) setDados(await r.json())
    else if (r?.status !== 403) toast('Erro ao carregar as mensagens', 'error')
  }, [toast])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    carregar()
  }, [carregar])

  async function chamar(chave: string, url: string, init: RequestInit, ok: (j: { enviados?: number; falhas?: number }) => void) {
    setOcupado(chave)
    try {
      const r = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...init })
      const j = await r.json()
      if (!r.ok) throw new Error(j.erro || 'Erro na operação')
      ok(j)
      await carregar()
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setOcupado(null)
    }
  }

  const alterar = (campos: Partial<MensagemAgendada>) => setForm(f => f && { ...f, ...campos })

  function abrir(m: MensagemAgendada) {
    setForm({ ...m })
    setNovaData('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function salvar() {
    if (!form) return
    // Data escolhida mas sem clicar em "Adicionar" também conta
    const datas = novaData ? [...form.datas, novaData] : form.datas
    chamar('salvar', '/api/mensagens', { method: 'POST', body: JSON.stringify({ ...form, datas }) }, () => {
      toast('Mensagem salva!', 'success')
      setForm(null)
    })
  }

  function alternarAtivo(m: MensagemAgendada) {
    chamar(m.id, '/api/mensagens', { method: 'POST', body: JSON.stringify({ ...m, ativo: !m.ativo }) },
      () => toast(m.ativo ? 'Mensagem pausada' : 'Mensagem ativada', 'success'))
  }

  function excluir(m: MensagemAgendada) {
    if (!confirm(`Excluir "${m.titulo}" e o histórico de envios dela?`)) return
    chamar(m.id, `/api/mensagens?id=${encodeURIComponent(m.id)}`, { method: 'DELETE' }, () => {
      toast('Mensagem excluída', 'info')
      if (form?.id === m.id) setForm(null)
    })
  }

  function enviar(m: MensagemAgendada) {
    if (!confirm(`Enviar "${m.titulo}" AGORA para: ${m.grupos.map(g => g.nome).join(', ')}?`)) return
    chamar(m.id, '/api/mensagens/enviar', { method: 'POST', body: JSON.stringify({ id: m.id }) },
      j => toast(j.falhas ? `${j.enviados} enviada(s), ${j.falhas} com falha` : 'Mensagem enviada!', j.falhas ? 'error' : 'success'))
  }

  if (!dados) return <div className="text-center py-16 text-gray-400">Carregando...</div>

  // Grupos do WhatsApp + os já salvos na mensagem (caso o WhatsApp esteja desconectado)
  const opcoes = form
    ? [...new Map([...form.grupos, ...dados.grupos].map(g => [g.jid, g])).values()].sort((a, b) => a.nome.localeCompare(b.nome))
    : []
  const dias = new Set((form?.dias_semana ?? '').split(',').filter(Boolean))
  const titulos = new Map(dados.mensagens.map(m => [m.id, m.titulo]))

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Megaphone className="h-6 w-6 text-blue-700" />
            Mensagens para Grupos
          </h1>
          <p className="text-gray-500 mt-1 text-sm">
            Cadastre a mensagem, os grupos, os dias e os horários. A plataforma envia sozinha (horário de Brasília).
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="icon" onClick={carregar} title="Atualizar"><RefreshCw className="h-4 w-4" /></Button>
          {!form && <Button onClick={() => abrir(NOVA)}><Plus className="h-4 w-4" /> Nova mensagem</Button>}
        </div>
      </div>

      {!dados.tabelaExiste && (
        <div className="flex gap-2 rounded-lg border border-yellow-300 bg-yellow-50 p-3 text-sm text-yellow-800">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>Rode o arquivo <code>MIGRATION_MENSAGENS.sql</code> no Supabase para começar a usar esta tela.</span>
        </div>
      )}
      {!dados.conectado && (
        <div className="flex gap-2 rounded-lg border border-yellow-300 bg-yellow-50 p-3 text-sm text-yellow-800">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          WhatsApp desconectado: não dá para listar os grupos nem enviar. Conecte na tela WhatsApp.
        </div>
      )}

      {form && (
        <Card className="border-blue-200">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">{form.id ? 'Editar mensagem' : 'Nova mensagem'}</CardTitle>
              <Button variant="ghost" size="icon" onClick={() => setForm(null)} title="Fechar"><X className="h-4 w-4" /></Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1">
              <Label htmlFor="titulo">Título (só para você identificar)</Label>
              <Input id="titulo" maxLength={80} placeholder="Ex: Última chance — Mega da Virada"
                value={form.titulo} onChange={e => alterar({ titulo: e.target.value })} />
            </div>

            <div className="space-y-1">
              <Label htmlFor="texto">Mensagem</Label>
              <textarea id="texto" rows={14} maxLength={10000} value={form.texto}
                onChange={e => alterar({ texto: e.target.value })}
                placeholder="Cole aqui a mensagem, com emojis e quebras de linha"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500" />
              <p className="text-xs text-gray-400">
                Use *asteriscos* para negrito. No envio, <code>{'{data}'}</code>, <code>{'{dia}'}</code> e <code>{'{hora}'}</code> viram
                a data, o dia da semana e a hora atuais. Ex.: &quot;{aplicarVariaveis('HOJE, {data} — {dia}')}&quot;.
              </p>
            </div>

            <div className="space-y-2">
              <Label>Grupos ({form.grupos.length} selecionado{form.grupos.length === 1 ? '' : 's'})</Label>
              {opcoes.length === 0 && <p className="text-sm text-gray-400">Nenhum grupo encontrado.</p>}
              <div className="grid sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto">
                {opcoes.map(g => {
                  const marcado = form.grupos.some(x => x.jid === g.jid)
                  return (
                    <label key={g.jid} className={`flex items-center gap-2 rounded-lg border p-2.5 text-sm cursor-pointer ${marcado ? 'border-blue-400 bg-blue-50' : 'border-gray-200'}`}>
                      <input type="checkbox" className="h-4 w-4 accent-blue-600 shrink-0" checked={marcado}
                        onChange={() => alterar({ grupos: marcado ? form.grupos.filter(x => x.jid !== g.jid) : [...form.grupos, g] })} />
                      <span className="truncate">{g.nome}</span>
                    </label>
                  )
                })}
              </div>
            </div>

            <div className="space-y-3">
              <Label>Quando enviar</Label>
              <div className="flex gap-2 flex-wrap">
                {([['semanal', 'Dias da semana (repete)'], ['datas', 'Datas específicas']] as const).map(([t, nome]) => (
                  <button key={t} type="button" onClick={() => { alterar({ tipo: t }); setNovaData('') }}
                    className={`px-4 h-9 rounded-lg text-sm font-semibold border ${form.tipo === t ? 'bg-blue-600 border-blue-700 text-white' : 'bg-white border-gray-300 text-gray-500'}`}
                  >{nome}</button>
                ))}
              </div>

              {form.tipo === 'semanal' ? (
                <>
                  <div className="flex gap-1.5 flex-wrap">
                    {NOMES_DIAS.map((d, i) => {
                      const k = String(i)
                      return (
                        <button key={k} type="button"
                          onClick={() => alterar({ dias_semana: (dias.has(k) ? [...dias].filter(x => x !== k) : [...dias, k]).sort().join(',') })}
                          className={`w-12 h-9 rounded-lg text-sm font-semibold border ${dias.has(k) ? 'bg-blue-600 border-blue-700 text-white' : 'bg-white border-gray-300 text-gray-500'}`}
                        >{d}</button>
                      )
                    })}
                  </div>
                  <div className="space-y-1 max-w-52">
                    <Label htmlFor="fim" className="text-xs">Enviar até o dia (opcional)</Label>
                    <Input id="fim" type="date" value={form.data_fim ?? ''} onChange={e => alterar({ data_fim: e.target.value || null })} />
                  </div>
                </>
              ) : (
                <div className="flex gap-2 flex-wrap items-center">
                  {form.datas.map(d => (
                    <span key={d} className="inline-flex items-center gap-1 rounded-lg bg-blue-100 text-blue-800 px-2.5 h-9 text-sm font-semibold">
                      {dataBR(d)}
                      <button type="button" title="Remover data" onClick={() => alterar({ datas: form.datas.filter(x => x !== d) })}><X className="h-3.5 w-3.5" /></button>
                    </span>
                  ))}
                  <Input type="date" aria-label="Nova data" className="w-44" value={novaData} onChange={e => setNovaData(e.target.value)} />
                  <Button variant="outline" size="sm" disabled={!novaData}
                    onClick={() => { alterar({ datas: [...new Set([...form.datas, novaData])].sort() }); setNovaData('') }}>
                    <Plus className="h-4 w-4" /> Adicionar data
                  </Button>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label>Horários</Label>
              <div className="flex gap-2 flex-wrap items-center">
                {form.horarios.map((h, i) => (
                  <div key={i} className="flex items-center gap-1">
                    <Input type="time" aria-label={`Horário ${i + 1}`} className="w-32" value={h}
                      onChange={e => alterar({ horarios: form.horarios.map((x, k) => k === i ? e.target.value : x) })} />
                    {form.horarios.length > 1 && (
                      <button type="button" title="Remover horário" className="text-gray-400 hover:text-red-500"
                        onClick={() => alterar({ horarios: form.horarios.filter((_, k) => k !== i) })}><X className="h-4 w-4" /></button>
                    )}
                  </div>
                ))}
                <Button variant="outline" size="sm" onClick={() => alterar({ horarios: [...form.horarios, ''] })}>
                  <Plus className="h-4 w-4" /> Horário
                </Button>
              </div>
            </div>

            <div className="flex gap-2">
              <Button onClick={salvar} loading={ocupado === 'salvar'} disabled={!dados.tabelaExiste}>
                <Save className="h-4 w-4" /> Salvar mensagem
              </Button>
              <Button variant="outline" onClick={() => setForm(null)}>Cancelar</Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Mensagens cadastradas</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {dados.mensagens.length === 0 && <p className="text-sm text-gray-400">Nenhuma mensagem cadastrada.</p>}
          {dados.mensagens.map(m => {
            const prox = proximoEnvio(m)
            return (
              <div key={m.id} className={`rounded-xl border p-4 space-y-2 ${m.ativo ? 'border-blue-200 bg-blue-50/30' : 'border-gray-200 bg-gray-50'}`}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="font-semibold text-gray-900">{m.titulo}</p>
                  <Badge variant={!m.ativo ? 'secondary' : prox ? 'success' : 'warning'}>
                    {!m.ativo ? 'Pausada' : prox ? `Próximo: ${dataHora(prox)}` : 'Sem envios futuros'}
                  </Badge>
                </div>
                <p className="text-sm text-gray-600">🕐 {quando(m)}</p>
                <p className="text-sm text-gray-600">👥 {m.grupos.map(g => g.nome).join(', ')}</p>
                <details className="text-sm">
                  <summary className="cursor-pointer text-blue-700">Ver mensagem</summary>
                  <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-green-50 border border-green-100 p-3 text-gray-800">{aplicarVariaveis(m.texto)}</p>
                </details>
                <div className="flex gap-2 flex-wrap">
                  <Button size="sm" variant="outline" onClick={() => abrir(m)} disabled={!!ocupado}><Pencil className="h-3.5 w-3.5" /> Editar</Button>
                  <Button size="sm" variant="outline" onClick={() => alternarAtivo(m)} disabled={!!ocupado}>{m.ativo ? 'Pausar' : 'Ativar'}</Button>
                  <Button size="sm" variant="outline" onClick={() => enviar(m)} loading={ocupado === m.id} disabled={!!ocupado || !dados.conectado}>
                    <Send className="h-3.5 w-3.5" /> Enviar agora
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => excluir(m)} disabled={!!ocupado} title="Excluir"><Trash2 className="h-3.5 w-3.5 text-red-500" /></Button>
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Últimos envios</CardTitle>
          <CardDescription>
            Se o WhatsApp estiver fora no horário, a plataforma tenta por até 15 minutos e depois registra o erro.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {dados.envios.length === 0 ? <p className="text-sm text-gray-400">Nenhum envio ainda.</p> : (
            <ul className="divide-y divide-gray-100 text-sm">
              {dados.envios.map(e => (
                <li key={e.id} className="py-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{titulos.get(e.mensagem_id)} → {e.grupo}</p>
                    <p className="text-xs text-gray-400">{dataHora(e.created_at)}{e.slot.startsWith('manual') ? ' (manual)' : ''}{e.detalhe ? ` — ${e.detalhe}` : ''}</p>
                  </div>
                  <Badge variant={e.status === 'enviado' ? 'success' : e.status === 'erro' ? 'destructive' : 'warning'}>
                    {e.status === 'enviado' ? 'Enviada' : e.status === 'erro' ? 'Erro' : 'Enviando'}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
