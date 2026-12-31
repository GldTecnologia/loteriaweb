'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { ArrowLeft, Layers } from 'lucide-react'
import { BolaoForm, type DadosBolao } from '@/components/boloes/BolaoForm'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Carregando, PageHeader, Vazio } from '@/components/ui/pagina'
import { useToast } from '@/components/ui/toast'
import type { Bolao } from '@/types'

export default function EditarBolaoPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { toast } = useToast()
  const [dados, setDados] = useState<{ bolao: Bolao; totalJogos: number } | null>(null)
  const [erro, setErro] = useState('')

  useEffect(() => {
    let ativo = true
    fetch(`/api/boloes/${id}`).then(async r => {
      const j = await r.json()
      if (!ativo) return
      if (r.status === 403) router.replace('/dashboard')
      else if (!j.ok) setErro(j.erro)
      else setDados(j)
    }).catch(() => { if (ativo) setErro('Não foi possível carregar o bolão. Tente novamente.') })
    return () => { ativo = false }
  }, [id, router])

  async function salvar(novo: DadosBolao) {
    const r = await fetch(`/api/boloes/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(novo),
    })
    const j = await r.json().catch(() => null)
    if (!j?.ok) throw new Error(j?.erro || 'Erro ao salvar o bolão')
    toast(j.filaAtualizada ? 'Bolão atualizado, inclusive na fila da conferência!' : 'Bolão atualizado!', 'success')
    router.push('/boloes')
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        titulo="Editar bolão"
        descricao={dados ? `${dados.bolao.modalidade} · Concurso ${dados.bolao.concurso}` : undefined}
        voltar={
          <Button asChild variant="outline" size="icon">
            <Link href="/boloes" aria-label="Voltar para bolões"><ArrowLeft className="h-4 w-4" /></Link>
          </Button>
        }
      />
      {erro ? (
        <Card>
          <Vazio icone={Layers} titulo="Bolão indisponível" acao={<Button asChild variant="outline"><Link href="/boloes">Voltar para bolões</Link></Button>}>{erro}</Vazio>
        </Card>
      ) : dados
        ? <BolaoForm bolao={dados.bolao} totalJogos={dados.totalJogos} onSalvar={salvar} />
        : <Carregando texto="Carregando bolão" />}
    </div>
  )
}
