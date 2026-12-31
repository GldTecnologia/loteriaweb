'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { CabecalhoBolao, Carregando, Dados, PageHeader, Vazio } from '@/components/ui/pagina'
import { ChevronRight, FileText, LayoutDashboard, Layers, ListChecks, Plus, Ticket } from 'lucide-react'
import Link from 'next/link'
import { formatBRL, formatDate } from '@/lib/utils'
import { isAdminEmail } from '@/lib/auth'
import type { Bolao } from '@/types'

interface BolaoComStats {
  bolao: Bolao
  totalJogos: number
  totalArrecadado: number
  totalParticipantes: number
}

interface Stats {
  boloesAbertos: number
  boloes: BolaoComStats[]
}

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats>({ boloesAbertos: 0, boloes: [] })
  const [loading, setLoading] = useState(true)
  const [isAdmin, setIsAdmin] = useState(false)
  const [logadoEmail, setLogadoEmail] = useState(false)

  useEffect(() => {
    async function load() {
      const supabase = createClient()
      const [boloesRes, jogosRes, userRes] = await Promise.all([
        supabase.from('boloes').select('*').eq('status', 'aberto').order('created_at', { ascending: false }),
        supabase.from('jogos').select('id, bolao_id, participante'),
        supabase.auth.getUser(),
      ])
      setIsAdmin(isAdminEmail(userRes.data.user?.email))
      setLogadoEmail(!!userRes.data.user)
      const boloes = boloesRes.data || []
      const jogos  = jogosRes.data || []
      setStats({
        boloesAbertos: boloes.length,
        boloes: boloes.map(b => {
          const jogosDoBolao = jogos.filter(j => Number(j.bolao_id) === Number(b.id))
          const n = jogosDoBolao.length
          const qtdJogos = Number(b.qtd_jogos) || 1
          const totalParticipantes = Math.floor(n / qtdJogos)
          // Arrecadado = participantes únicos × valor_cota (cada participante paga 1 cota independente de quantos jogos tem)
          const participantesUnicos = new Set(jogosDoBolao.map(j => j.participante?.toLowerCase())).size
          return { bolao: b, totalJogos: n, totalArrecadado: participantesUnicos * Number(b.valor_cota || 0), totalParticipantes }
        }),
      })
      setLoading(false)
    }
    load()
  }, [])

  const atalhos = [
    ...(isAdmin ? [{ href: '/boloes', label: 'Gerenciar bolões', desc: 'Abrir, encerrar e acompanhar', icon: Layers }] : []),
    ...(logadoEmail ? [{ href: '/conferencia', label: 'Conferir resultados', desc: 'Verificar números sorteados', icon: ListChecks }] : []),
    { href: '/relatorios', label: 'Relatórios', desc: 'Consultar jogos e pagamentos', icon: FileText },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        icone={LayoutDashboard}
        titulo="Dashboard"
        descricao={loading ? 'Visão geral dos bolões' : `${stats.boloesAbertos} ${stats.boloesAbertos === 1 ? 'bolão em andamento' : 'bolões em andamento'}`}
      />

      {loading && <Carregando texto="Carregando bolões" />}

      {!loading && stats.boloes.map(b => (
        <Card key={b.bolao.id} className="overflow-hidden">
          <CabecalhoBolao
            modalidade={b.bolao.modalidade}
            concurso={b.bolao.concurso}
            legenda={`Sorteio em ${formatDate(b.bolao.data_sorteio)}${b.bolao.hora_sorteio ? `, às ${b.bolao.hora_sorteio.slice(0, 5)}` : ''}`}
            etiqueta={<Badge variant="success">Aberto</Badge>}
          />
          <CardContent className="space-y-5 pt-4 sm:pt-5">
            <Dados
              className="lg:grid-cols-5"
              itens={[
                { rotulo: 'Prêmio estimado', valor: formatBRL(b.bolao.valor_premio_inicial) },
                { rotulo: 'Valor da cota', valor: formatBRL(b.bolao.valor_cota) },
                { rotulo: 'Jogos', valor: b.totalJogos },
                { rotulo: 'Participantes', valor: b.totalParticipantes },
                { rotulo: 'Arrecadado', valor: formatBRL(b.totalArrecadado) },
              ]}
            />
            <div className="flex gap-2">
              <Button asChild className="flex-1 sm:flex-none">
                <Link href={`/jogos?bolao=${b.bolao.id}`}><Ticket className="h-4 w-4" />Incluir jogos</Link>
              </Button>
              {isAdmin && (
                <Button asChild variant="outline" className="flex-1 sm:flex-none">
                  <Link href="/boloes">Ver bolões</Link>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ))}

      {!loading && stats.boloes.length === 0 && (
        <Card>
          <Vazio
            icone={Layers}
            titulo="Nenhum bolão aberto"
            acao={isAdmin && <Button asChild><Link href="/boloes/novo"><Plus className="h-4 w-4" />Criar bolão</Link></Button>}
          >
            {isAdmin ? 'Crie um bolão para começar a receber apostas.' : 'Assim que um bolão abrir, ele aparece aqui.'}
          </Vazio>
        </Card>
      )}

      <nav aria-label="Atalhos do dashboard" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {atalhos.map(item => (
          <Link key={item.href} href={item.href} className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-blue-300">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700"><item.icon className="h-5 w-5" aria-hidden /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-slate-900">{item.label}</span>
              <span className="block truncate text-xs text-slate-500">{item.desc}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-blue-700" aria-hidden />
          </Link>
        ))}
      </nav>
    </div>
  )
}
