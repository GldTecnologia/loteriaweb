'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { BolaoForm, type DadosBolao } from '@/components/boloes/BolaoForm'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/pagina'
import { useToast } from '@/components/ui/toast'
import { createClient } from '@/lib/supabase/client'

export default function NovoBolaoPage() {
  const router = useRouter()
  const { toast } = useToast()

  useEffect(() => {
    createClient().auth.getUser().then(({ data }) => {
      if (!data.user) router.replace('/dashboard')
    })
  }, [router])

  async function criar(dados: DadosBolao) {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    const { apostas_ate, ...resto } = dados
    const { error } = await supabase.from('boloes').insert({
      ...resto,
      ...(apostas_ate ? { apostas_ate } : {}),
      status: 'aberto',
      created_by: user?.id || null,
    })
    if (error) throw error
    toast('Bolão criado com sucesso!', 'success')
    router.push('/boloes')
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        titulo="Novo bolão"
        descricao="Configure o concurso para receber apostas"
        voltar={
          <Button asChild variant="outline" size="icon">
            <Link href="/boloes" aria-label="Voltar para bolões"><ArrowLeft className="h-4 w-4" /></Link>
          </Button>
        }
      />

      <BolaoForm onSalvar={criar} />
    </div>
  )
}
