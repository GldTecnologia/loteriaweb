'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { Mail, Lock, Eye, EyeOff, MessageCircle, ArrowLeft, Ticket, QrCode, ListChecks } from 'lucide-react'
import { Marca } from '@/components/Marca'
import { Segmentado } from '@/components/ui/pagina'
import { normalizarTelefone } from '@/lib/utils'

type Mode = 'whatsapp' | 'login'

const VANTAGENS = [
  { icone: Ticket, texto: 'Registre seus jogos e acompanhe as cotas' },
  { icone: QrCode, texto: 'Pague por PIX e receba o comprovante no WhatsApp' },
  { icone: ListChecks, texto: 'Resultados conferidos automaticamente' },
]

export default function LoginPage() {
  const router = useRouter()
  const { toast } = useToast()
  const [mode, setMode] = useState<Mode>('login')
  const [loading, setLoading] = useState(false)
  const [showPass, setShowPass] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [telefone, setTelefone] = useState('')
  const [codigo, setCodigo] = useState('')
  const [codigoEnviadoPara, setCodigoEnviadoPara] = useState<string | null>(null)
  const [reenviarEm, setReenviarEm] = useState(0)
  const [avisoCodigo, setAvisoCodigo] = useState('')

  useEffect(() => {
    if (reenviarEm <= 0) return
    const t = setTimeout(() => setReenviarEm(v => v - 1), 1000)
    return () => clearTimeout(t)
  }, [reenviarEm])

  async function pedirCodigo(e?: React.FormEvent, novo = false) {
    e?.preventDefault()
    if (!normalizarTelefone(telefone)) { toast('Informe o WhatsApp com DDD (ex: 62999999999)', 'error'); return }
    setLoading(true)
    try {
      const r = await fetch('/api/acesso/solicitar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ telefone, novo }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.erro || 'Erro ao enviar o código')
      const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
      setCodigoEnviadoPara(j.mascara)
      setCodigo('')
      if (j.reaproveitado) {
        // Código anterior ainda vale: não gera outro
        setAvisoCodigo(`Você já recebeu um código às ${hora(j.enviadoEm)} e ele ainda vale até ${hora(j.expiraEm)}. Confira a conversa no WhatsApp.`)
        setReenviarEm(Math.max(0, 60 - Math.floor((Date.now() - new Date(j.enviadoEm).getTime()) / 1000)))
        toast('Use o código que já foi enviado no seu WhatsApp', 'info')
      } else {
        setAvisoCodigo(`Enviamos o código às ${hora(j.enviadoEm)}. Ele vale até ${hora(j.expiraEm)}.`)
        setReenviarEm(60)
        toast('Código enviado no seu WhatsApp', 'success')
      }
    } catch (err) {
      toast((err as Error).message, 'error')
    } finally {
      setLoading(false)
    }
  }

  async function entrarComCodigo(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const r = await fetch('/api/acesso/verificar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ telefone, codigo }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.erro || 'Código inválido')
      router.push('/jogos')
    } catch (err) {
      toast((err as Error).message, 'error')
    } finally {
      setLoading(false)
    }
  }

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      router.push('/dashboard')
    } catch (err: unknown) {
      toast((err as Error).message || 'Erro ao fazer login', 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background lg:flex-row">
      {/* Marca */}
      <div className="flex flex-col justify-between border-b-4 border-destaque bg-blue-700 px-6 pb-16 pt-[calc(2rem+env(safe-area-inset-top))] text-white sm:px-10 lg:w-[44%] lg:border-b-0 lg:border-r-4 lg:p-12">
        <div className="mx-auto flex w-full max-w-md items-center gap-3 lg:mx-0">
          <Marca className="h-11 w-11 shrink-0" />
          <h1 className="text-xl font-semibold tracking-tight">Gestão de Apostas</h1>
        </div>
        <div className="hidden max-w-md lg:block">
          <p className="text-balance text-4xl font-semibold leading-tight tracking-tight">Seu bolão organizado, do jogo ao pagamento.</p>
          <ul className="mt-8 space-y-4 text-blue-100">
            {VANTAGENS.map(({ icone: Icone, texto }) => (
              <li key={texto} className="flex items-center gap-3">
                <Icone className="h-5 w-5 shrink-0 text-destaque" aria-hidden />
                {texto}
              </li>
            ))}
          </ul>
        </div>
        <p className="hidden text-sm text-blue-200 lg:block">Sistema independente, sem vínculo com a CAIXA.</p>
      </div>

      <div className="flex flex-1 items-start justify-center px-4 pb-8 lg:items-center lg:p-12">
      <div className="-mt-10 w-full max-w-md lg:mt-0">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
          <h2 className="mb-1 text-xl font-semibold tracking-tight text-slate-900">Entrar</h2>
          <p className="mb-5 text-sm text-slate-500">Participantes entram pelo WhatsApp.</p>
          <Segmentado
            className="mb-6"
            rotulo="Forma de acesso"
            valor={mode}
            onChange={setMode}
            opcoes={[
              { valor: 'login', rotulo: <><Mail className="h-4 w-4" aria-hidden /> E-mail</> },
              { valor: 'whatsapp', rotulo: <><MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp</> },
            ]}
          />

          {mode === 'whatsapp' ? (
            !codigoEnviadoPara ? (
              <form onSubmit={pedirCodigo} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="tel">Seu WhatsApp</Label>
                  <div className="relative">
                    <MessageCircle className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      id="tel" type="tel" inputMode="tel" autoComplete="tel"
                      placeholder="DDD + número (ex: 62999999999)"
                      className={`pl-9 ${telefone.trim() ? (normalizarTelefone(telefone) ? 'border-green-500' : 'border-red-400') : ''}`}
                      value={telefone}
                      onChange={e => setTelefone(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <p className="text-xs text-slate-500">
                  Vamos enviar um código de 6 números no seu WhatsApp. O acesso vale até o fim do horário de apostas do bolão.
                </p>
                <Button type="submit" className="w-full" loading={loading} size="lg">
                  Receber código no WhatsApp
                </Button>
              </form>
            ) : (
              <form onSubmit={entrarComCodigo} className="space-y-4">
                <button type="button" onClick={() => setCodigoEnviadoPara(null)} className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
                  <ArrowLeft className="h-4 w-4" /> Trocar número
                </button>
                <p className="text-sm text-slate-600">
                  WhatsApp <b>{codigoEnviadoPara}</b>. {avisoCodigo}
                </p>
                <div className="space-y-1.5">
                  <Label htmlFor="codigo">Código</Label>
                  <Input
                    id="codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                    placeholder="000000"
                    className="text-center text-2xl tracking-[0.5em] font-mono"
                    value={codigo}
                    onChange={e => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    autoFocus
                    required
                  />
                </div>
                <Button type="submit" className="w-full" loading={loading} size="lg" disabled={codigo.length !== 6}>
                  Entrar
                </Button>
                <button
                  type="button"
                  disabled={reenviarEm > 0 || loading}
                  onClick={() => pedirCodigo(undefined, true)}
                  className="w-full text-sm text-blue-700 disabled:text-slate-400"
                >
                  {reenviarEm > 0 ? `Reenviar código em ${reenviarEm}s` : 'Não recebi, enviar um novo código'}
                </button>
              </form>
            )
          ) : (
            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">E-mail</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="seu@email.com"
                    className="pl-9"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Senha</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    id="password"
                    type={showPass ? 'text' : 'password'}
                    placeholder="••••••••"
                    className="pl-9 pr-9"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(v => !v)}
                    aria-label={showPass ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-0 top-0 grid h-10 w-10 place-items-center text-slate-400 hover:text-slate-600"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <Button type="submit" className="w-full" loading={loading} size="lg">
                Entrar
              </Button>
            </form>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-slate-500 lg:hidden">
          Sistema independente, sem vínculo com a CAIXA.
        </p>
      </div>
      </div>
    </div>
  )
}
