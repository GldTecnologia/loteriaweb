import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type { DashboardData, DashboardFilters } from '@/types/dashboard'

export const FILTROS_PADRAO: DashboardFilters = { modality: '', contest: '', poolId: '', status: 'ativos' }

const CHAVE_AUTO = 'dashboard_atualizacao_min'
export const INTERVALOS = [0, 1, 5, 15] as const   // minutos; 0 = desligada

const PADRAO_MIN = 1

function lerIntervalo(): number {
  const v = localStorage.getItem(CHAVE_AUTO)
  return v !== null && (INTERVALOS as readonly number[]).includes(Number(v)) ? Number(v) : PADRAO_MIN
}
function ouvirIntervalo(avisar: () => void) {
  window.addEventListener('storage', avisar)
  return () => window.removeEventListener('storage', avisar)
}
function setIntervalo(min: number) {
  localStorage.setItem(CHAVE_AUTO, String(min))
  window.dispatchEvent(new Event('storage'))   // o navegador só avisa as outras abas
}

interface Resposta { consulta: string; versao: number; data?: DashboardData; erro?: string }

function montarConsulta(f: DashboardFilters) {
  const p = new URLSearchParams({ situacao: f.status })
  if (f.modality) p.set('modalidade', f.modality)
  if (f.contest) p.set('concurso', f.contest)
  if (f.poolId) p.set('bolao', f.poolId)
  return p.toString()
}

async function buscar(consulta: string, signal: AbortSignal): Promise<DashboardData> {
  const res = await fetch(`/api/dashboard?${consulta}`, { signal, cache: 'no-store' })
  if (res.status === 401) throw new Error('Sua sessão expirou. Entre novamente.')
  if (!res.ok) throw new Error('Não foi possível carregar os dados.')
  return res.json()
}

export function useDashboard() {
  const [filters, setFilters] = useState(FILTROS_PADRAO)
  const [versao, setVersao] = useState(0)
  const [resposta, setResposta] = useState<Resposta | null>(null)
  const intervalo = useSyncExternalStore(ouvirIntervalo, lerIntervalo, () => PADRAO_MIN)

  const consulta = montarConsulta(filters)
  const buscando = !resposta || resposta.consulta !== consulta || resposta.versao !== versao

  // Uma requisição por vez: mudar o filtro ou atualizar cancela a anterior
  useEffect(() => {
    const c = new AbortController()
    buscar(consulta, c.signal).then(
      data => { if (!c.signal.aborted) setResposta({ consulta, versao, data }) },
      (e: Error) => {
        if (c.signal.aborted) return
        const erro = e instanceof TypeError ? 'Sem conexão com o servidor.' : e.message
        // Só mantém os dados anteriores se forem dos mesmos filtros
        setResposta(ant => ({ consulta, versao, erro, data: ant?.consulta === consulta ? ant.data : undefined }))
      },
    )
    return () => c.abort()
  }, [consulta, versao])

  // Atualização automática: conta a partir da última resposta e espera a aba voltar a ficar visível
  useEffect(() => {
    if (!intervalo || buscando) return
    const atualizar = () => setVersao(v => v + 1)
    const aoVoltar = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', aoVoltar); atualizar() } }
    const t = setTimeout(() => {
      if (document.hidden) document.addEventListener('visibilitychange', aoVoltar)
      else atualizar()
    }, intervalo * 60_000)
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', aoVoltar) }
  }, [intervalo, buscando])

  return {
    filters, setFilters,
    data: resposta?.data,
    erro: buscando ? undefined : resposta?.erro,
    buscando,
    atualizar: useCallback(() => setVersao(v => v + 1), []),
    intervalo, setIntervalo,
  }
}
