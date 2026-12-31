'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent } from '@/components/ui/card'
import { Aviso, CabecalhoBolao, Carregando, Dados, PageHeader, Vazio } from '@/components/ui/pagina'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import Link from 'next/link'
import { Layers, Plus, CheckCircle, XCircle, Lock, Pencil, RefreshCw, Ticket, Trash2 } from 'lucide-react'
import { formatBRL, formatDate } from '@/lib/utils'
import { isAdminEmail } from '@/lib/auth'
import type { Bolao, StatusBolao } from '@/types'

const STATUS_CONFIG: Record<StatusBolao, { label: string; variant: 'success' | 'warning' | 'secondary'; icon: React.ElementType }> = {
  aberto:    { label: 'Aberto',     variant: 'success',   icon: CheckCircle },
  encerrado: { label: 'Encerrado',  variant: 'secondary', icon: Lock        },
  sorteado:  { label: 'Sorteado',   variant: 'warning',   icon: Layers      },
}

export default function BoloesPage() {
  const { toast } = useToast()
  const [boloes, setBoloes] = useState<Bolao[]>([])
  const [loading, setLoading] = useState(true)
  const [isAdmin, setIsAdmin] = useState(false)
  const [sincronizando, setSincronizando] = useState<number | null>(null)
  const [confirmandoExclusao, setConfirmandoExclusao] = useState<number | null>(null)
  const [excluindo, setExcluindo] = useState<number | null>(null)

  async function load() {
    const supabase = createClient()
    const [sessionRes, boloesRes] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from('boloes').select('*').order('created_at', { ascending: false }),
    ])
    setIsAdmin(isAdminEmail(sessionRes.data.user?.email))
    if (boloesRes.error) toast('Erro ao carregar bolões', 'error')
    setBoloes(boloesRes.data || [])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function alterarStatus(id: number, status: StatusBolao) {
    const supabase = createClient()
    const { error } = await supabase.from('boloes').update({ status }).eq('id', id)
    if (error) { toast('Erro ao atualizar status', 'error'); return }
    toast(status === 'encerrado' ? 'Bolão encerrado!' : 'Bolão reaberto!', 'success')
    load()
  }

  async function excluirBolao(id: number) {
    setExcluindo(id)
    const supabase = createClient()

    const { error: erroJogos } = await supabase.from('jogos').delete().eq('bolao_id', id)
    if (erroJogos) {
      toast('Erro ao excluir jogos do bolão', 'error')
      setExcluindo(null)
      return
    }

    const { error } = await supabase.from('boloes').delete().eq('id', id)
    if (error) {
      toast('Erro ao excluir bolão', 'error')
    } else {
      setBoloes(prev => prev.filter(b => b.id !== id))
      toast('Bolão e jogos excluídos!', 'info')
    }
    setExcluindo(null)
    setConfirmandoExclusao(null)
  }

  async function sincronizar(bolao: Bolao) {
    setSincronizando(bolao.id)
    try {
      const res = await fetch('/api/sincronizar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bolao_id: bolao.id }),
      })
      const json = await res.json()
      if (!res.ok) { toast(json.error || 'Erro ao sincronizar', 'error'); return }
      toast(json.mensagem, 'success')
    } catch {
      toast('Erro ao sincronizar', 'error')
    } finally {
      setSincronizando(null)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader icone={Layers} titulo="Bolões" descricao="Gerencie os bolões abertos e encerrados">
        {isAdmin && (
          <Button asChild><Link href="/boloes/novo"><Plus className="h-4 w-4" />Novo bolão</Link></Button>
        )}
      </PageHeader>

      {loading && <Carregando texto="Carregando bolões" />}

      {!loading && boloes.length === 0 && (
        <Card>
          <Vazio
            icone={Layers}
            titulo="Nenhum bolão cadastrado"
            acao={isAdmin && <Button asChild><Link href="/boloes/novo"><Plus className="h-4 w-4" />Criar primeiro bolão</Link></Button>}
          >
            Crie o primeiro bolão para começar.
          </Vazio>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {boloes.map(bolao => {
          const cfg = STATUS_CONFIG[bolao.status]
          const StatusIcon = cfg.icon
          const confirmando = confirmandoExclusao === bolao.id

          return (
            <Card key={bolao.id} className="flex flex-col overflow-hidden">
              <CabecalhoBolao
                modalidade={bolao.modalidade}
                concurso={bolao.concurso}
                etiqueta={<Badge variant={cfg.variant}><StatusIcon className="mr-1 h-3 w-3" aria-hidden />{cfg.label}</Badge>}
                legenda={bolao.descricao}
              />
              <CardContent className="flex flex-1 flex-col pt-4 sm:pt-5">
                <Dados
                  className="sm:grid-cols-2"
                  itens={[
                    { rotulo: 'Sorteio', valor: `${formatDate(bolao.data_sorteio)}${bolao.hora_sorteio ? `, ${bolao.hora_sorteio.slice(0, 5)}` : ''}` },
                    { rotulo: 'Valor da cota', valor: formatBRL(bolao.valor_cota) },
                    { rotulo: 'Prêmio estimado', valor: formatBRL(bolao.valor_premio_inicial) },
                    { rotulo: 'Por participante', valor: `${bolao.qtd_jogos} jogo${bolao.qtd_jogos > 1 ? 's' : ''} de ${bolao.qtd_numeros} números` },
                  ]}
                />

                <div className="mt-auto flex flex-wrap gap-2 pt-5">
                  {bolao.status === 'aberto' ? (
                    <>
                      <Button asChild size="sm" className="flex-1">
                        <Link href={`/jogos?bolao=${bolao.id}`}><Ticket className="h-4 w-4" />Incluir jogos</Link>
                      </Button>
                      {isAdmin && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => alterarStatus(bolao.id, 'encerrado')}
                        >
                          <XCircle className="h-3.5 w-3.5 text-red-500" />
                          Encerrar
                        </Button>
                      )}
                    </>
                  ) : (
                    <>
                      {isAdmin && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => alterarStatus(bolao.id, 'aberto')}
                          >
                            <CheckCircle className="h-3.5 w-3.5 text-green-500" />
                            Reabrir
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            loading={sincronizando === bolao.id}
                            onClick={() => sincronizar(bolao)}
                          >
                            <RefreshCw className="h-3.5 w-3.5 text-blue-500" />
                            Sincronizar
                          </Button>
                        </>
                      )}
                    </>
                  )}
                  {isAdmin && (
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/boloes/${bolao.id}/editar`} aria-label={`Editar bolão ${bolao.modalidade} ${bolao.concurso}`}>
                        <Pencil className="h-3.5 w-3.5 text-principal" />Editar
                      </Link>
                    </Button>
                  )}
                  {isAdmin && !confirmando && (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => setConfirmandoExclusao(bolao.id)}
                      className="ml-auto h-9 w-9 text-slate-400 hover:text-red-600"
                      title="Excluir bolão"
                      aria-label={`Excluir bolão ${bolao.modalidade} ${bolao.concurso}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                {confirmando && (
                  <Aviso className="mt-4" titulo="Excluir o bolão e todos os jogos dele?">
                    <p>Essa ação não pode ser desfeita.</p>
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" variant="destructive" loading={excluindo === bolao.id} onClick={() => excluirBolao(bolao.id)}>Sim, excluir</Button>
                      <Button size="sm" variant="outline" onClick={() => setConfirmandoExclusao(null)}>Cancelar</Button>
                    </div>
                  </Aviso>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
