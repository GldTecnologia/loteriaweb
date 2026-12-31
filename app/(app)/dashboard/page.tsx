'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Layers, Ticket, Users, Wallet } from 'lucide-react'
import { ContestCard } from '@/components/dashboard/ContestCard'
import { DashboardEmptyState } from '@/components/dashboard/DashboardEmptyState'
import { DashboardFilters } from '@/components/dashboard/DashboardFilters'
import { DashboardHeader } from '@/components/dashboard/DashboardHeader'
import { DashboardKpiCard } from '@/components/dashboard/DashboardKpiCard'
import { DashboardSkeleton } from '@/components/dashboard/DashboardSkeleton'
import { FinancialSummary } from '@/components/dashboard/FinancialSummary'
import { MyGames } from '@/components/dashboard/MyGames'
import { Painel } from '@/components/dashboard/Painel'
import { PoolTimeline } from '@/components/dashboard/PoolTimeline'
import { QuickActions } from '@/components/dashboard/QuickActions'
import { ServiceStatus } from '@/components/dashboard/ServiceStatus'
import { Button } from '@/components/ui/button'
import { Aviso } from '@/components/ui/pagina'
import { FILTROS_PADRAO, useDashboard } from '@/hooks/useDashboard'
import { cn, formatBRL } from '@/lib/utils'
import type { PoolOption } from '@/types/dashboard'

const SEM_OPCOES: PoolOption[] = []
const numero = (n: number | null | undefined) => n == null ? null : n > 0 && n < 10 ? `0${n}` : n.toLocaleString('pt-BR')

export default function DashboardPage() {
  const router = useRouter()
  const { filters, setFilters, data, erro, buscando, atualizar, intervalo, setIntervalo } = useDashboard()
  const [bolaoId, setBolaoId] = useState<number | null>(null)

  const falhou = !data && !!erro
  const carregando = !data && !erro
  const s = data?.summary
  const atual = data?.contests.find(c => c.poolId === bolaoId) ?? data?.contests[0]
  const filtrado = JSON.stringify(filters) !== JSON.stringify(FILTROS_PADRAO)
  const tentar = <Button size="sm" variant="outline" className="mt-3" onClick={atualizar}>Tentar novamente</Button>

  function verDetalhes(id: number) {
    setBolaoId(id)
    document.getElementById('andamento')?.scrollIntoView({ behavior: 'smooth' })
  }

  const meus = data?.myGames?.flatMap(l => l.games) ?? []
  const nomeAtual = atual && `${atual.specialName ?? atual.modality}, concurso ${atual.contestNumber}`

  return (
    <div data-largura="total" className="space-y-6">
      <DashboardHeader atualizadoEm={data?.updatedAt} buscando={buscando} onAtualizar={atualizar} intervalo={intervalo} onIntervalo={setIntervalo}>
        <DashboardFilters filtros={filters} onChange={setFilters} opcoes={data?.options ?? SEM_OPCOES} comSituacao={!!data?.emailLogin} />
      </DashboardHeader>

      {erro && (
        <div role="alert">
          <Aviso titulo={erro}>
            {data && <p>Os dados abaixo são da última atualização.</p>}
            {tentar}
          </Aviso>
        </div>
      )}

      {!falhou && (
        <div className={cn('space-y-6 transition-opacity', buscando && data && 'opacity-60')} aria-busy={buscando}>
          <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 xl:grid-cols-4 xl:gap-6">
            <DashboardKpiCard title="Bolões ativos" description="Em andamento" icon={Layers} color="azul" loading={carregando} value={numero(s?.activePools)}
              onClick={data?.admin ? () => router.push('/boloes') : undefined} />
            <DashboardKpiCard title="Jogos registrados" description="Total de apostas" icon={Ticket} color="azul" loading={carregando} value={numero(s?.registeredGames)}
              onClick={() => router.push('/relatorios')} />
            <DashboardKpiCard title="Participantes" description="Total de participantes" icon={Users} color="azul" loading={carregando} value={numero(s?.participants)} />
            {data && !data.emailLogin
              ? <DashboardKpiCard title="Meus jogos" description={`${meus.filter(j => j.paid).length} com pagamento confirmado`} icon={Wallet} color="verde" value={data.myGames ? numero(meus.length) : null} />
              : <DashboardKpiCard title={carregando ? 'Carregando' : 'Total arrecadado'} description={carregando ? '' : 'Valor recebido'} icon={Wallet} color="verde" loading={carregando} value={s?.totalCollected == null ? null : formatBRL(s.totalCollected)} />}
          </div>

          {carregando && <DashboardSkeleton />}

          {data && (
            <>
              {data.myGames !== undefined && (
                <Painel titulo="Meus jogos" legenda="Registrados no seu WhatsApp"><MyGames lotes={data.myGames} /></Painel>
              )}

              <section aria-label="Concursos">
                <h2 className="mb-4 font-titulo text-lg font-bold text-slate-900">{filters.status === 'ativos' ? 'Concursos em andamento' : 'Concursos'}</h2>
                {data.contests.length === 0
                  ? <DashboardEmptyState admin={data.admin} filtrado={filtrado} onLimpar={() => setFilters(FILTROS_PADRAO)} />
                  : (
                    <div className={cn('grid gap-4 xl:gap-6', data.contests.length > 1 && 'xl:grid-cols-2')}>
                      {data.contests.map(c => (
                        <ContestCard key={c.poolId} concurso={c} admin={data.admin} onDetalhes={() => verDetalhes(c.poolId)}
                          selecionado={data.contests.length > 1 && c.poolId === atual?.poolId} />
                      ))}
                    </div>
                  )}
              </section>

              <div className="grid gap-6 lg:grid-cols-5">
                {atual && (
                  <Painel id="andamento" titulo="Andamento do bolão" legenda={nomeAtual} className="lg:col-span-3">
                    <PoolTimeline etapas={atual.timeline} />
                  </Painel>
                )}
                <Painel titulo="Acesso rápido" className={atual ? 'lg:col-span-2' : 'lg:col-span-5'}>
                  <QuickActions admin={data.admin} porEmail={data.emailLogin} />
                </Painel>
              </div>

              {data.admin && (
                <div className="grid gap-6 lg:grid-cols-5">
                  {atual && (
                    <Painel titulo="Resumo financeiro" legenda={nomeAtual} className="lg:col-span-3">
                      <FinancialSummary resumo={atual.financial} />
                    </Painel>
                  )}
                  {data.services && (
                    <Painel titulo="Status dos serviços" className={atual ? 'lg:col-span-2' : 'lg:col-span-5'}>
                      <ServiceStatus servicos={data.services} />
                    </Painel>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
