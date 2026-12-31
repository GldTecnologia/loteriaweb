'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import { Aviso, Interruptor, PageHeader } from '@/components/ui/pagina'
import { isAdminEmail } from '@/lib/auth'
import { formatBRL, normalizarTelefone } from '@/lib/utils'
import { Users, Plus, Trash2, Save, Send, CheckCircle, Undo2, XCircle, Pencil, X, AlarmClock } from 'lucide-react'

interface Grupo { nome: string; modalidades: string[] }
interface Participante { id: number; nome_grupo: string; nome: string; telefone: string; cotas: number; ativo: boolean }
interface Cobranca {
  id: string; participante: string; participante_id: number | null; telefone: string; valor: number
  status: 'pendente' | 'aguardando_revisao' | 'pago' | 'cancelado'; modalidade: string | null
  ciclo_inicio: number | null; ciclo_fim: number | null; mensagens_enviadas: number
  ultima_cobranca_em: string | null; pago_em: string | null; created_at: string
}

const STATUS: Record<Cobranca['status'], { texto: string; variant: 'success' | 'warning' | 'destructive' | 'secondary' }> = {
  pago:               { texto: 'Pago',        variant: 'success' },
  pendente:           { texto: 'Pendente',    variant: 'warning' },
  aguardando_revisao: { texto: 'Em revisão',  variant: 'destructive' },
  cancelado:          { texto: 'Cancelado',   variant: 'secondary' },
}

function fmtTel(t: string) {
  const d = t.replace(/\D/g, '').replace(/^55/, '')
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return t
}
// Mesmas regras de lib/cobrancaMensal.ts (LEMBRETE)
const ATRASO_APOS_DIAS = 2
const LEMBRETES_MAX = 3
const diasAtraso = (c: Cobranca) => Math.floor((Date.now() - new Date(c.created_at).getTime()) / 86_400_000)
const atrasada = (c: Cobranca) => c.status === 'pendente' && diasAtraso(c) >= ATRASO_APOS_DIAS

const fmtData = (s: string | null) => s ? new Date(s).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'

export default function ParticipantesPage() {
  const router = useRouter()
  const { toast } = useToast()
  const [grupos, setGrupos] = useState<Grupo[]>([])
  const [grupo, setGrupo] = useState('')
  const [participantes, setParticipantes] = useState<Participante[]>([])
  const [cobrancas, setCobrancas] = useState<Cobranca[]>([])
  const [erroMigration, setErroMigration] = useState(false)
  const [carregando, setCarregando] = useState(false)

  const [form, setForm] = useState({ nome: '', telefone: '', cotas: '1' })
  const [editando, setEditando] = useState<Participante | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [acaoId, setAcaoId] = useState<string | null>(null)

  const [avulsa, setAvulsa] = useState({ modalidade: '', valor: '', tipo: 'normal' as 'normal' | 'atraso' })
  const [enviandoAvulsa, setEnviandoAvulsa] = useState(false)

  useEffect(() => {
    createClient().auth.getUser().then(({ data }) => {
      if (!isAdminEmail(data.user?.email)) router.replace('/dashboard')
    })
    fetch('/api/participantes').then(r => r.json()).then(j => {
      setGrupos(j.grupos || [])
      if (j.grupos?.length) setGrupo(j.grupos[0].nome)
    })
  }, [router])

  const carregar = useCallback(async () => {
    if (!grupo) return
    setCarregando(true)
    try {
      const r = await fetch(`/api/participantes?grupo=${encodeURIComponent(grupo)}`)
      const j = await r.json()
      setErroMigration(!!j.migration)
      setParticipantes(j.participantes || [])
      setCobrancas(j.cobrancas || [])
    } finally {
      setCarregando(false)
    }
  }, [grupo])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    carregar()
  }, [carregar])

  const modalidades = grupos.find(g => g.nome === grupo)?.modalidades ?? []
  const totalCotas = participantes.filter(p => p.ativo).reduce((s, p) => s + Number(p.cotas), 0)

  // Ciclos (modalidade + concurso inicial) mais recentes primeiro
  const ciclos = useMemo(() => {
    const m = new Map<string, Cobranca[]>()
    for (const c of cobrancas) {
      const k = `${c.modalidade ?? '—'} · concursos ${c.ciclo_inicio ?? '?'}–${c.ciclo_fim ?? '?'}`
      if (!m.has(k)) m.set(k, [])
      m.get(k)!.push(c)
    }
    return [...m]
  }, [cobrancas])

  async function salvarParticipante() {
    if (!form.nome.trim()) { toast('Informe o nome', 'error'); return }
    if (!normalizarTelefone(form.telefone)) { toast('WhatsApp inválido (DDD + número)', 'error'); return }
    setSalvando(true)
    try {
      const body = editando
        ? { id: editando.id, nome: form.nome, telefone: form.telefone, cotas: Number(form.cotas), ativo: editando.ativo }
        : { nome_grupo: grupo, nome: form.nome, telefone: form.telefone, cotas: Number(form.cotas) }
      const r = await fetch('/api/participantes', {
        method: editando ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.erro || 'Erro ao salvar')
      toast(editando ? 'Participante atualizado' : 'Participante cadastrado', 'success')
      setForm({ nome: '', telefone: '', cotas: '1' })
      setEditando(null)
      await carregar()
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setSalvando(false)
    }
  }

  async function alternarAtivo(p: Participante) {
    const r = await fetch('/api/participantes', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...p, ativo: !p.ativo }),
    })
    if (!r.ok) { toast((await r.json()).erro || 'Erro', 'error'); return }
    await carregar()
  }

  async function excluir(p: Participante) {
    if (!window.confirm(`Excluir ${p.nome} do grupo ${grupo}?`)) return
    const r = await fetch(`/api/participantes?id=${p.id}`, { method: 'DELETE' })
    if (!r.ok) { toast((await r.json()).erro || 'Erro', 'error'); return }
    toast('Participante excluído', 'info')
    await carregar()
  }

  async function acaoCobranca(id: string, acao: 'reenviar' | 'marcar_pago' | 'marcar_pendente' | 'cancelar', atraso?: boolean) {
    setAcaoId(id)
    try {
      const r = await fetch('/api/cobrancas-mensal', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ acao, id, atraso }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.erro || 'Erro')
      toast(atraso ? 'Cobrança de atraso enviada no WhatsApp' : { reenviar: 'Cobrança reenviada no WhatsApp', marcar_pago: 'Marcado como pago', marcar_pendente: 'Voltou para pendente', cancelar: 'Cobrança cancelada' }[acao], 'success')
      await carregar()
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setAcaoId(null)
    }
  }

  async function enviarAvulsa() {
    const modalidade = avulsa.modalidade || modalidades[0]
    const valor = Number(avulsa.valor.replace(',', '.'))
    if (!modalidade) { toast('Grupo sem modalidade ativa', 'error'); return }
    if (!(valor > 0)) { toast('Informe o valor por cota', 'error'); return }
    if (!window.confirm(`Enviar cobrança${avulsa.tipo === 'atraso' ? ' DE ATRASO' : ''} de ${formatBRL(valor)} por cota (${modalidade}) para ${participantes.filter(p => p.ativo).length} participante(s) de ${grupo} no WhatsApp?`)) return
    setEnviandoAvulsa(true)
    try {
      const r = await fetch('/api/cobrancas-mensal', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acao: 'avulsa', nome_grupo: grupo, modalidade, valor_por_cota: valor, atraso: avulsa.tipo === 'atraso' }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.erro || 'Erro')
      toast(`${j.enviadas} enviada(s)${j.existentes ? `, ${j.existentes} já existiam neste ciclo` : ''}${j.semWhatsapp?.length ? `, sem WhatsApp: ${j.semWhatsapp.join(', ')}` : ''}`, 'success')
      await carregar()
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setEnviandoAvulsa(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icone={Users}
        titulo="Participantes dos grupos"
        descricao="Quem participa de cada bolão mensal, a parte de cada um no rateio e o controle das cobranças individuais."
      >
        <Select value={grupo} onValueChange={v => { setGrupo(v); setEditando(null); setForm({ nome: '', telefone: '', cotas: '1' }) }}>
          <SelectTrigger className="w-full min-w-56 sm:w-60"><SelectValue placeholder="Escolha o grupo" /></SelectTrigger>
          <SelectContent>
            {grupos.map(g => <SelectItem key={g.nome} value={g.nome}>{g.nome}</SelectItem>)}
          </SelectContent>
        </Select>
      </PageHeader>

      {erroMigration && (
        <Aviso>
          Rode o arquivo <code>MIGRATION_MENSAL.sql</code> no Supabase para usar o cadastro de participantes.
        </Aviso>
      )}

      {/* Participantes */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Participantes{grupo && ` de ${grupo}`}</CardTitle>
          <CardDescription>
            Na renovação, o valor a pagar é dividido pela soma das cotas ({totalCotas || 0}) e cada pessoa recebe
            a cobrança no privado com o PIX dela. Sem ninguém cadastrado, vale a regra antiga (só mensagem no grupo).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_200px_100px_auto] gap-3 items-end">
            <div className="space-y-1">
              <Label className="text-xs">Nome</Label>
              <Input placeholder="Nome e sobrenome" value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value.toUpperCase() })} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">WhatsApp</Label>
              <Input type="tel" placeholder="11999999999" value={form.telefone}
                className={form.telefone ? (normalizarTelefone(form.telefone) ? 'border-green-500' : 'border-red-400') : ''}
                onChange={e => setForm({ ...form, telefone: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Cotas</Label>
              <Input type="number" min={0.5} step={0.5} value={form.cotas} onChange={e => setForm({ ...form, cotas: e.target.value })} />
            </div>
            <div className="flex gap-2">
              <Button onClick={salvarParticipante} loading={salvando} disabled={!grupo || erroMigration}>
                {editando ? <><Save className="h-4 w-4" /> Salvar</> : <><Plus className="h-4 w-4" /> Adicionar</>}
              </Button>
              {editando && (
                <Button variant="outline" size="icon" onClick={() => { setEditando(null); setForm({ nome: '', telefone: '', cotas: '1' }) }}>
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>WhatsApp</th>
                  <th>Cotas</th>
                  <th>Situação</th>
                  <th><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                {participantes.map(p => (
                  <tr key={p.id} className={p.ativo ? '' : 'bg-slate-50'}>
                    <td className="titulo font-medium text-slate-900">{p.nome}</td>
                    <td data-rotulo="WhatsApp" className="whitespace-nowrap tabular-nums text-slate-600">{fmtTel(p.telefone)}</td>
                    <td data-rotulo="Cotas" className="tabular-nums">{Number(p.cotas)}</td>
                    <td data-rotulo="Situação">
                      <Interruptor ligado={p.ativo} onChange={() => alternarAtivo(p)} rotulo={p.ativo ? 'Ativo' : 'Inativo'} />
                    </td>
                    <td className="acoes whitespace-nowrap sm:text-right">
                      <Button variant="ghost" size="icon" className="text-blue-700" title="Editar" aria-label={`Editar ${p.nome}`}
                        onClick={() => { setEditando(p); setForm({ nome: p.nome, telefone: p.telefone, cotas: String(p.cotas) }) }}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="text-slate-400 hover:text-red-600" title="Excluir" aria-label={`Excluir ${p.nome}`} onClick={() => excluir(p)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
                {!participantes.length && (
                  <tr><td colSpan={5} className="vazio py-8! text-center text-slate-500">
                    {carregando ? 'Carregando…' : 'Nenhum participante cadastrado neste grupo'}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Controle de pagamento */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Controle de pagamento</CardTitle>
          <CardDescription>
            Cobranças individuais geradas na renovação. O robô dá baixa sozinho quando a pessoa encaminha o comprovante.
            Pendente há {ATRASO_APOS_DIAS}+ dias vira atrasado e recebe lembrete a cada 2 dias (até {LEMBRETES_MAX}x, das 10h às 20h).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {ciclos.map(([ciclo, lista]) => {
            const pagos = lista.filter(c => c.status === 'pago')
            const validas = lista.filter(c => c.status !== 'cancelado')
            return (
              <div key={ciclo} className="space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <p className="font-semibold text-slate-800 text-sm">{ciclo}</p>
                  <p className="text-xs text-slate-500">
                    {pagos.length}/{validas.length} pagos · {formatBRL(pagos.reduce((s, c) => s + Number(c.valor), 0))} de {formatBRL(validas.reduce((s, c) => s + Number(c.valor), 0))}
                  </p>
                </div>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="tabela">
                    <thead>
                      <tr>
                        <th>Participante</th>
                        <th>Valor</th>
                        <th>Status</th>
                        <th>Cobrado / Pago</th>
                        <th><span className="sr-only">Ações</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {lista.map(c => (
                        <tr key={c.id} className={atrasada(c) ? 'bg-red-50/60' : ''}>
                          <td className="titulo font-medium text-slate-900">{c.participante}</td>
                          <td data-rotulo="Valor" className="whitespace-nowrap tabular-nums">{formatBRL(Number(c.valor))}</td>
                          <td data-rotulo="Situação">
                            {atrasada(c)
                              ? <Badge variant="destructive">Atrasado · {diasAtraso(c)} dia{diasAtraso(c) === 1 ? '' : 's'}</Badge>
                              : <Badge variant={STATUS[c.status].variant}>{STATUS[c.status].texto}</Badge>}
                          </td>
                          <td data-rotulo="Cobrado / pago" className="text-xs text-slate-500">
                            {fmtData(c.ultima_cobranca_em)} · {Math.max(0, c.mensagens_enviadas - 1)}/{LEMBRETES_MAX} lembretes{c.pago_em ? ` · pago ${fmtData(c.pago_em)}` : ''}
                          </td>
                          <td className="acoes whitespace-nowrap sm:space-x-1 sm:text-right">
                            {c.status !== 'pago' && c.status !== 'cancelado' && (<>
                              <Button size="sm" variant="outline" loading={acaoId === c.id} onClick={() => acaoCobranca(c.id, 'reenviar', false)} title="Reenviar cobrança (texto normal)" aria-label="Reenviar cobrança (texto normal)">
                                <Send className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="sm" variant="outline" disabled={acaoId === c.id} onClick={() => acaoCobranca(c.id, 'reenviar', true)} title="Cobrar atraso (texto de atraso)" aria-label="Cobrar atraso (texto de atraso)" className="text-orange-600">
                                <AlarmClock className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => acaoCobranca(c.id, 'marcar_pago')} title="Marcar como pago" aria-label="Marcar como pago" className="text-green-700">
                                <CheckCircle className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => acaoCobranca(c.id, 'cancelar')} title="Cancelar cobrança" aria-label="Cancelar cobrança" className="text-red-500">
                                <XCircle className="h-3.5 w-3.5" />
                              </Button>
                            </>)}
                            {c.status === 'pago' && (
                              <Button size="sm" variant="outline" onClick={() => acaoCobranca(c.id, 'marcar_pendente')} title="Voltar para pendente" aria-label="Voltar para pendente">
                                <Undo2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          })}
          {!ciclos.length && <p className="text-sm text-slate-400">Nenhuma cobrança individual ainda. Elas são criadas na próxima renovação.</p>}

          {/* Cobrança avulsa */}
          <div className="rounded-xl border border-dashed border-slate-300 p-4 space-y-3">
            <p className="text-sm font-semibold text-slate-700">Enviar cobrança agora (fora da renovação / teste)</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-[180px_140px_170px_auto] gap-3 items-end">
              <div className="space-y-1">
                <Label className="text-xs">Modalidade</Label>
                <Select value={avulsa.modalidade || modalidades[0] || ''} onValueChange={v => setAvulsa({ ...avulsa, modalidade: v })}>
                  <SelectTrigger><SelectValue placeholder="Modalidade" /></SelectTrigger>
                  <SelectContent>{modalidades.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Valor por cota (R$)</Label>
                <Input inputMode="decimal" placeholder="0,01" value={avulsa.valor} onChange={e => setAvulsa({ ...avulsa, valor: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Mensagem</Label>
                <Select value={avulsa.tipo} onValueChange={v => setAvulsa({ ...avulsa, tipo: v as 'normal' | 'atraso' })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="normal">Cobrança normal</SelectItem>
                    <SelectItem value="atraso">Em atraso</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button className="sm:max-lg:col-span-full" onClick={enviarAvulsa} loading={enviandoAvulsa} disabled={!participantes.some(p => p.ativo)}>
                <Send className="h-4 w-4" /> Enviar para {participantes.filter(p => p.ativo).length} participante(s)
              </Button>
            </div>
            <p className="text-xs text-slate-400">
              Cada participante ativo recebe no privado o PIX de (valor por cota × cotas) e o pedido do comprovante.
              Para testar, cadastre só você no grupo e use R$ 0,01.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
