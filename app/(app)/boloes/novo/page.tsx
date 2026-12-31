'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { BolaoForm, type DadosBolao } from '@/components/boloes/BolaoForm'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/pagina'
import { useToast } from '@/components/ui/toast'
import { isAdminEmail } from '@/lib/auth'
import { enviarApi } from '@/lib/enviarApi'
import { createClient } from '@/lib/supabase/client'

export default function NovoBolaoPage() {
  const router = useRouter()
  const { toast } = useToast()

  useEffect(() => {
    createClient().auth.getUser().then(({ data }) => {
      if (!isAdminEmail(data.user?.email)) router.replace('/dashboard')
    })
  }, [router])

  async function criar(dados: DadosBolao) {
    await enviarApi('/api/boloes', 'POST', dados)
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
