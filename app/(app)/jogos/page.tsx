'use client'

import { Suspense, useEffect, useState, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { ContestSummaryCard } from '@/components/games/ContestSummaryCard'
import { GamesListPanel } from '@/components/games/GamesListPanel'
import { GamesPageSkeleton } from '@/components/games/GamesPageSkeleton'
import { LotteryTicketCard } from '@/components/games/LotteryTicketCard'
import { ParticipantForm } from '@/components/games/ParticipantForm'
import { SorteioGlobo } from '@/components/SorteioGlobo'
import { useToast } from '@/components/ui/toast'
import { Lock, Ticket } from 'lucide-react'
import { Aviso, PageHeader, Vazio } from '@/components/ui/pagina'
import { corModalidade } from '@/lib/modalidades'
import { TermosModal } from '@/components/TermosModal'
import { pad3, numerosToAposta, normalizarTelefone, apostasAbertas } from '@/lib/utils'
import { MODALIDADE_CONFIG } from '@/types'
import type { Bolao, Modalidade, JogoStaging } from '@/types'
import Link from 'next/link'
import { v4 as uuidv4 } from 'uuid'
import { validarChavePixAuto, detectarTipoPix } from '@/lib/validarPix'

function validarNome(nome: string): { valido: boolean; erro?: string } {
  const partes = nome.trim().split(/\s+/).filter(p => p.length >= 2)
  if (nome.trim().length === 0) return { valido: false }
  if (partes.length < 2) return { valido: false, erro: 'Informe nome e sobrenome' }
  return { valido: true }
}

function JogosPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const bolaoIdParam = searchParams.get('bolao')
  const { toast } = useToast()

  const [bolaoAtivo, setBolaoAtivo] = useState<Bolao | null>(null)
  const [loadingBolao, setLoadingBolao] = useState(true)
  const [mostrarTermos, setMostrarTermos] = useState(false)

  // O prazo pode vencer com a tela aberta
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 10_000)
    return () => clearInterval(t)
  }, [])

  const [participante, setParticipante] = useState('')
  const [chavePix, setChavePix] = useState('')
  const [telefone, setTelefone] = useState('')
  // WhatsApp confirmado pelo login com código: vem preenchido e travado
  const [telefoneConfirmado, setTelefoneConfirmado] = useState(false)

  useEffect(() => {
    fetch('/api/acesso/me').then(r => r.json()).then(j => {
      if (j.logado && j.telefone) {
        setTelefone(String(j.telefone).replace(/^55/, ''))
        setTelefoneConfirmado(true)
      }
    }).catch(() => {})
  }, [])
  const [selecionados, setSelecionados] = useState<number[]>([])
  const [staging, setStaging] = useState<JogoStaging[]>([])
  const [nextSeq, setNextSeq] = useState('001')
  const [jogosSalvosParticipante, setJogosSalvosParticipante] = useState(0)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    async function loadBolao() {
      const supabase = createClient()

      let data: Bolao | null = null

      if (bolaoIdParam) {
        const res = await supabase
          .from('boloes')
          .select('*')
          .eq('id', bolaoIdParam)
          .single()
        data = res.data || null
      } else {
        const res = await supabase
          .from('boloes')
          .select('*')
          .eq('status', 'aberto')
          .order('created_at', { ascending: false })
          .limit(1)
          .single()
        data = res.data || null
      }

      setBolaoAtivo(data)
      setLoadingBolao(false)

      if (data && !sessionStorage.getItem('termos_bolao_aceitos')) {
        setMostrarTermos(true)
      }
    }
    loadBolao()
  }, [bolaoIdParam])

  const calcNextSeq = useCallback(async (participanteNome: string, bolaoId: number) => {
    if (!participanteNome.trim()) return '001'
    const supabase = createClient()
    const { data } = await supabase
      .from('jogos')
      .select('sequencia')
      .eq('bolao_id', bolaoId)
      .ilike('participante', participanteNome.trim())

    const jogosSalvos = data?.length ?? 0
    setJogosSalvosParticipante(jogosSalvos)

    const inStaging = staging.filter(j =>
      j.participante.toLowerCase() === participanteNome.toLowerCase()
    )

    const allSeqs = [
      ...(data?.map(d => parseInt(d.sequencia, 10)) || []),
      ...inStaging.map(j => parseInt(j.sequencia, 10)),
    ].filter(n => !isNaN(n))

    const max = allSeqs.length > 0 ? Math.max(...allSeqs) : 0
    return pad3(max + 1)
  }, [staging])

  useEffect(() => {
    if (!participante.trim() || !bolaoAtivo) {
      setJogosSalvosParticipante(0)
      return
    }
    const timeout = setTimeout(async () => {
      const seq = await calcNextSeq(participante, bolaoAtivo.id)
      setNextSeq(seq)
    }, 400)
    return () => clearTimeout(timeout)
  }, [participante, bolaoAtivo, staging, calcNextSeq])

  function handleAceitarTermos() {
    sessionStorage.setItem('termos_bolao_aceitos', '1')
    setMostrarTermos(false)
  }

  function handleRecusarTermos() {
    router.push('/dashboard')
  }

  function gerarSurpresinha() {
    if (!bolaoAtivo) return
    const max = MODALIDADE_CONFIG[bolaoAtivo.modalidade as Modalidade].max
    const qtd = bolaoAtivo.qtd_numeros
    const pool = Array.from({ length: max }, (_, i) => i + 1)
    const result: number[] = []
    while (result.length < qtd) {
      const idx = Math.floor(Math.random() * pool.length)
      result.push(pool.splice(idx, 1)[0])
    }
    setSelecionados(result.sort((a, b) => a - b))
  }

  function completarJogo() {
    if (!bolaoAtivo) return
    const max = MODALIDADE_CONFIG[bolaoAtivo.modalidade as Modalidade].max
    const qtd = bolaoAtivo.qtd_numeros
    const faltam = qtd - selecionados.length
    if (faltam <= 0) return
    const pool = Array.from({ length: max }, (_, i) => i + 1)
      .filter(n => !selecionados.includes(n))
    const extras: number[] = []
    while (extras.length < faltam) {
      const idx = Math.floor(Math.random() * pool.length)
      extras.push(pool.splice(idx, 1)[0])
    }
    setSelecionados(prev => [...prev, ...extras].sort((a, b) => a - b))
  }

  const [verificando, setVerificando] = useState(false)
  const [globoAberto, setGloboAberto] = useState(false)

  function prazoEncerrado(): boolean {
    if (bolaoAtivo && !apostasAbertas(bolaoAtivo)) {
      toast('As apostas deste bolão já estão encerradas.', 'error')
      return true
    }
    return false
  }

  async function adicionarAoStaging() {
    if (prazoEncerrado()) return
    if (!bolaoAtivo) return
    if (!participante.trim()) { toast('Informe o participante', 'error'); return }
    const nomeValidado = validarNome(participante)
    if (!nomeValidado.valido) { toast(nomeValidado.erro ?? 'Informe nome e sobrenome', 'error'); return }
    if (!chavePix.trim()) { toast('Informe a chave PIX do participante', 'error'); return }
    const pixValidado = validarChavePixAuto(chavePix)
    if (!pixValidado.valido) { toast(pixValidado.erro ?? 'Chave PIX inválida', 'error'); return }
    if (!normalizarTelefone(telefone)) { toast('Informe o WhatsApp com DDD (ex: 11999999999)', 'error'); return }

    const qtdNumeros = bolaoAtivo.qtd_numeros
    const qtdJogosMax = bolaoAtivo.qtd_jogos
    const jogosNoStaging = staging.filter(j => j.participante.toLowerCase() === participante.trim().toLowerCase()).length
    const jogosTotal = jogosSalvosParticipante + jogosNoStaging

    if (jogosTotal >= qtdJogosMax) {
      toast(`${participante.trim().toUpperCase()} já atingiu o limite de ${qtdJogosMax} jogo${qtdJogosMax > 1 ? 's' : ''} neste bolão`, 'error')
      return
    }

    if (selecionados.length !== qtdNumeros) {
      toast(`Selecione exatamente ${qtdNumeros} números (${selecionados.length} selecionados)`, 'error')
      return
    }

    const apostaAtual = numerosToAposta([...selecionados].sort((a, b) => a - b))

    const duplicadoStaging = staging.find(j => numerosToAposta(j.numeros) === apostaAtual)
    if (duplicadoStaging) {
      toast(`Jogo duplicado na lista — esses números já foram adicionados por ${duplicadoStaging.participante}`, 'error')
      return
    }

    setVerificando(true)
    try {
      const supabase = createClient()
      const { data: duplicadoBanco } = await supabase
        .from('jogos')
        .select('participante')
        .eq('bolao_id', bolaoAtivo.id)
        .eq('aposta', apostaAtual)
        .limit(1)

      if (duplicadoBanco && duplicadoBanco.length > 0) {
        toast(`Jogo duplicado — esses números já foram registrados por ${duplicadoBanco[0].participante}`, 'error')
        return
      }
    } finally {
      setVerificando(false)
    }

    const jogo: JogoStaging = {
      tempId: uuidv4(),
      numeros: [...selecionados].sort((a, b) => a - b),
      quantidade: qtdNumeros,
      sequencia: nextSeq,
      participante: participante.trim().toUpperCase(),
      chavePix: pixValidado.formatado ?? chavePix.trim(),
    }

    setStaging(prev => [...prev, jogo])
    setSelecionados([])

    const nextN = parseInt(nextSeq, 10) + 1
    setNextSeq(pad3(nextN))
    toast('Jogo adicionado à lista!', 'success')
  }

  function removerDoStaging(tempId: string) {
    setStaging(prev => prev.filter(j => j.tempId !== tempId))
  }

  async function confirmarTodos() {
    if (prazoEncerrado()) return
    if (staging.length === 0) { toast('Nenhum jogo para confirmar', 'error'); return }
    if (!bolaoAtivo) return
    const telefoneNorm = normalizarTelefone(telefone)
    if (!telefoneNorm) { toast('Informe o WhatsApp com DDD (ex: 11999999999)', 'error'); return }
    const qtdJogosMax = bolaoAtivo.qtd_jogos ?? 99
    setSalvando(true)

    try {
      const supabase = createClient()

      const participantesNoStaging = [...new Set(staging.map(j => j.participante))]
      const { data: jogosExistentes } = await supabase
        .from('jogos')
        .select('participante')
        .eq('bolao_id', bolaoAtivo.id)
        .in('participante', participantesNoStaging)

      const faltando: string[] = []
      for (const p of participantesNoStaging) {
        const savedCount = jogosExistentes?.filter(j =>
          j.participante.toLowerCase() === p.toLowerCase()
        ).length ?? 0
        const stagingCount = staging.filter(j =>
          j.participante.toLowerCase() === p.toLowerCase()
        ).length
        const total = savedCount + stagingCount
        if (total < qtdJogosMax) {
          faltando.push(`${p} (${total}/${qtdJogosMax})`)
        }
      }

      if (faltando.length > 0) {
        toast(
          `Jogo(s) incompletos — faltam jogos: ${faltando.join(' · ')}`,
          'error'
        )
        setSalvando(false)
        return
      }

      const apostasNoStaging = staging.map(j => numerosToAposta(j.numeros))
      const { data: duplicadosFinal } = await supabase
        .from('jogos')
        .select('participante, aposta')
        .eq('bolao_id', bolaoAtivo.id)
        .in('aposta', apostasNoStaging)

      if (duplicadosFinal && duplicadosFinal.length > 0) {
        const msgs = duplicadosFinal.map(d => `[${d.aposta}] → ${d.participante}`)
        toast(`Jogo(s) já registrado(s) por outro usuário: ${msgs.join(' · ')}`, 'error')
        setSalvando(false)
        return
      }

      const { data: { user } } = await supabase.auth.getUser()

      const codigoAuth = uuidv4()
      const registros = staging.map(j => ({
        bolao_id: bolaoAtivo.id,
        modalidade: bolaoAtivo.modalidade,
        user_id: user?.id || null,
        participante: j.participante,
        sequencia: j.sequencia,
        aposta: numerosToAposta(j.numeros),
        quantidade: j.quantidade,
        chave_pix: j.chavePix || null,
        telefone: telefoneNorm,
        codigo_autenticacao: codigoAuth,
        status_pagamento: 'pendente' as const,
        data: new Date().toISOString(),
      }))

      let { data: inserted, error } = await supabase
        .from('jogos')
        .insert(registros)
        .select('id')

      // Banco ainda sem a coluna telefone (MIGRATION_PAGAMENTO.sql não rodada):
      // salva sem telefone para não travar o cadastro; o robô fica desligado.
      let roboAtivo = true
      if (error && /telefone/i.test(error.message)) {
        console.warn('[jogos] coluna telefone ausente — rode MIGRATION_PAGAMENTO.sql')
        roboAtivo = false
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const semTelefone = registros.map(({ telefone, ...r }) => r)
        ;({ data: inserted, error } = await supabase.from('jogos').insert(semTelefone).select('id'))
      }

      if (error) throw error

      // Robô de pagamento: cria a cobrança e chama o participante no WhatsApp
      if (roboAtivo) try {
        const r = await fetch('/api/cobrancas', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ codigo_autenticacao: codigoAuth }),
        })
        const j = await r.json()
        if (!r.ok || !j.ok) console.warn('[cobrancas]', j.erro)
        else if (!j.enviada) toast('Não foi possível enviar a mensagem no WhatsApp. Confira o número.', 'info')
      } catch (e) {
        console.warn('[cobrancas]', (e as Error).message)
      }

      toast(`${staging.length} jogo(s) registrado(s) com sucesso!`, 'success')
      setStaging([])
      setSelecionados([])
      setParticipante('')
      setChavePix('')
      setTelefone('')
      setJogosSalvosParticipante(0)
      setNextSeq('001')

      if (inserted && inserted[0]) {
        router.push(`/comprovante/${inserted[0].id}`)
      }
    } catch (err: unknown) {
      toast((err as Error).message || 'Erro ao salvar jogos', 'error')
    } finally {
      setSalvando(false)
    }
  }

  if (loadingBolao) return <GamesPageSkeleton />

  if (!bolaoAtivo) {
    return (
      <Card>
        <Vazio
          icone={Ticket}
          titulo="Nenhum bolão aberto"
          acao={<Button asChild variant="outline"><Link href="/dashboard">Voltar ao início</Link></Button>}
        >
          É necessário ter um bolão aberto para incluir jogos.
        </Vazio>
      </Card>
    )
  }

  const modalidade = bolaoAtivo.modalidade as Modalidade
  const qtdNumeros = bolaoAtivo.qtd_numeros ?? MODALIDADE_CONFIG[modalidade].minQtd
  const qtdJogosMax = bolaoAtivo.qtd_jogos ?? 99
  const bloqueado = !apostasAbertas(bolaoAtivo, new Date(agora))

  const nomeAtual = participante.trim().toLowerCase()
  const jogosNaLista = (nome: string) => staging.filter(j => j.participante.toLowerCase() === nome).length
  const usados = jogosSalvosParticipante + jogosNaLista(nomeAtual)
  // Sem nome digitado, a lista mostra a contagem do último participante incluído
  const contagemDe = participante.trim() || (staging.at(-1)?.participante ?? '')

  return (
    <>
    <TermosModal aberto={mostrarTermos} onAceitar={handleAceitarTermos} onRecusar={handleRecusarTermos} />
    <SorteioGlobo
      aberto={globoAberto}
      onFechar={() => setGloboAberto(false)}
      modalidade={modalidade}
      dezenas={qtdNumeros}
      cor={corModalidade(modalidade)}
      onUsar={nums => { setSelecionados(nums); setGloboAberto(false) }}
    />
    <div data-largura="total" className="space-y-4">
      <PageHeader icone={Ticket} titulo="Incluir jogos" descricao="Registro e gerenciamento de apostas." />

      <ContestSummaryCard bolao={bolaoAtivo} aberto={!bloqueado} />

      {bloqueado && (
        <Aviso icone={Lock}>O prazo de inclusão de jogos para este concurso foi encerrado.</Aviso>
      )}

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12 xl:gap-5">
        <div className="min-w-0 space-y-4 xl:col-span-8">
          <ParticipantForm
            nome={participante} onNome={setParticipante} validaNome={validarNome(participante)}
            sequencia={nextSeq}
            pix={chavePix} onPix={setChavePix} validaPix={validarChavePixAuto(chavePix)} tipoPix={detectarTipoPix(chavePix)}
            telefone={telefone} onTelefone={setTelefone} telefoneValido={!!normalizarTelefone(telefone)} telefoneConfirmado={telefoneConfirmado}
            desabilitado={bloqueado || salvando}
          />
          <LotteryTicketCard
            modalidade={modalidade} dezenas={qtdNumeros} maxJogos={qtdJogosMax}
            restantes={nomeAtual ? qtdJogosMax - usados : null}
            selecionados={selecionados} onSelecionar={setSelecionados}
            onSurpresinha={gerarSurpresinha} onCompletar={completarJogo} onGlobo={() => setGloboAberto(true)}
            onAdicionar={adicionarAoStaging} verificando={verificando} bloqueado={bloqueado || salvando}
          />
        </div>
        <aside className="min-w-0 xl:sticky xl:top-[88px] xl:col-span-4">
          <GamesListPanel
            modalidade={modalidade} jogos={staging} contagemDe={contagemDe} usados={nomeAtual ? usados : jogosNaLista(contagemDe.toLowerCase())} salvos={jogosSalvosParticipante} maxJogos={qtdJogosMax}
            valorCota={bolaoAtivo.valor_cota} onRemover={removerDoStaging} onConfirmar={confirmarTodos}
            salvando={salvando} bloqueado={bloqueado}
          />
        </aside>
      </div>
    </div>
    </>
  )
}

export default function JogosPage() {
  return (
    <Suspense
      fallback={<GamesPageSkeleton />}
    >
      <JogosPageContent />
    </Suspense>
  )
}
