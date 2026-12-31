'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

import { useToast } from '@/components/ui/toast'
import { PageHeader } from '@/components/ui/pagina'
import { CheckCircle, QrCode, Settings, XCircle } from 'lucide-react'
import { isAdminEmail } from '@/lib/auth'
import type { ChavePix } from '@/types'
import { validarChavePix, DICA_PIX, type TipoPix } from '@/lib/validarPix'

const TIPO_PIX = ['CPF', 'CNPJ', 'EMAIL', 'TELEFONE', 'ALEATORIA'] as const

export default function ConfiguracoesPage() {
  const router = useRouter()
  const { toast } = useToast()
  const [chavePix, setChavePix] = useState<ChavePix | null>(null)

  useEffect(() => {
    createClient().auth.getUser().then(({ data }) => {
      if (!isAdminEmail(data.user?.email)) router.replace('/dashboard')
    })
  }, [router])
  const [loadingPix, setLoadingPix] = useState(false)
  const [formPix, setFormPix] = useState({ chave: '', tipo: 'EMAIL', nome: '', cidade: '' })

  async function loadData() {
    const supabase = createClient()
    const pixRes = await supabase.from('chave_pix').select('*').limit(1).single()
    if (pixRes.data) {
      setChavePix(pixRes.data)
      setFormPix({
        chave: pixRes.data.chave ?? '',
        tipo: pixRes.data.tipo ?? 'EMAIL',
        nome: pixRes.data.nome ?? '',
        cidade: pixRes.data.cidade ?? '',
      })
    }
  }

  useEffect(() => { loadData() }, [])

  const validacaoPix = formPix.chave.trim()
    ? validarChavePix(formPix.tipo as TipoPix, formPix.chave)
    : null

  async function salvarPix() {
    if (!formPix.nome.trim())   { toast('Informe o nome do recebedor', 'error'); return }
    if (!formPix.cidade.trim()) { toast('Informe a cidade', 'error'); return }
    const v = validarChavePix(formPix.tipo as TipoPix, formPix.chave)
    if (!v.valido) { toast(v.erro ?? 'Chave PIX inválida', 'error'); return }
    // Salva a chave já normalizada (ex: +5511... para telefone)
    const dadosSalvar = { ...formPix, chave: v.formatado ?? formPix.chave }
    setLoadingPix(true)
    const supabase = createClient()
    if (chavePix) {
      await supabase.from('chave_pix').update(dadosSalvar).eq('id', chavePix.id)
    } else {
      await supabase.from('chave_pix').insert(dadosSalvar)
    }
    toast('Chave PIX salva!', 'success')
    setLoadingPix(false)
    loadData()
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader icone={Settings} titulo="Configurações" descricao="Chave PIX que recebe o pagamento das cotas" />

      {/* Chave PIX */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-blue-50">
              <QrCode className="h-5 w-5 text-blue-700" />
            </div>
            <div>
              <CardTitle>Chave PIX</CardTitle>
              <CardDescription>Usada para gerar QR codes de pagamento das cotas</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Tipo da chave</Label>
              <Select value={formPix.tipo} onValueChange={v => setFormPix(p => ({ ...p, tipo: v, chave: '' }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TIPO_PIX.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Chave PIX</Label>
              <div className="relative">
                <Input
                  placeholder={DICA_PIX[formPix.tipo as TipoPix]}
                  value={formPix.chave}
                  onChange={e => setFormPix(p => ({ ...p, chave: e.target.value }))}
                  className={
                    validacaoPix
                      ? validacaoPix.valido
                        ? 'border-green-500 pr-9'
                        : 'border-red-400 pr-9'
                      : ''
                  }
                />
                {validacaoPix && (
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2">
                    {validacaoPix.valido
                      ? <CheckCircle className="h-4 w-4 text-green-600" />
                      : <XCircle className="h-4 w-4 text-red-500" />}
                  </span>
                )}
              </div>
              {validacaoPix && !validacaoPix.valido && (
                <p className="text-xs text-red-500">{validacaoPix.erro}</p>
              )}
              {validacaoPix?.valido && validacaoPix.formatado && validacaoPix.formatado !== formPix.chave && (
                <p className="text-xs text-green-600">Será salvo como: <strong>{validacaoPix.formatado}</strong></p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Nome do recebedor</Label>
              <Input
                placeholder="Nome completo"
                value={formPix.nome}
                onChange={e => setFormPix(p => ({ ...p, nome: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Cidade</Label>
              <Input
                placeholder="Cidade"
                value={formPix.cidade}
                onChange={e => setFormPix(p => ({ ...p, cidade: e.target.value }))}
              />
            </div>
          </div>
          <Button onClick={salvarPix} loading={loadingPix}>
            <CheckCircle className="h-4 w-4" />
            Salvar chave PIX
          </Button>
        </CardContent>
      </Card>

    </div>
  )
}
