'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { Mail, Lock, Eye, EyeOff, MessageCircle, ArrowLeft } from 'lucide-react'
import { normalizarTelefone } from '@/lib/utils'

type Mode = 'whatsapp' | 'login'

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
    <div className="min-h-screen bg-gradient-to-br from-blue-900 via-blue-800 to-blue-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-green-500 shadow-xl mb-4 text-4xl">
            🍀
          </div>
          <h1 className="text-3xl font-bold text-white">Gestão de Apostas</h1>
          <p className="text-blue-300 mt-1">Sistema de gestão de apostas</p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-2xl shadow-2xl p-8">
          {/* Tabs */}
          <div className="flex gap-2 p-1 bg-gray-100 rounded-lg mb-6">
            <button
              onClick={() => setMode('login')}
              className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-md text-sm font-medium transition-all ${
                mode === 'login'
                  ? 'bg-white text-blue-800 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              <Mail className="h-4 w-4" />
              E-mail
            </button>
            <button
              onClick={() => setMode('whatsapp')}
              className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-md text-sm font-medium transition-all ${
                mode === 'whatsapp'
                  ? 'bg-white text-green-700 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </button>
          </div>

          {mode === 'whatsapp' ? (
            !codigoEnviadoPara ? (
              <form onSubmit={pedirCodigo} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="tel">Seu WhatsApp</Label>
                  <div className="relative">
                    <MessageCircle className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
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
                <p className="text-xs text-gray-500">
                  Vamos enviar um código de 6 números no seu WhatsApp. O acesso vale até o fim do horário de apostas do bolão.
                </p>
                <Button type="submit" className="w-full bg-green-600 hover:bg-green-700" loading={loading} size="lg">
                  Receber código no WhatsApp
                </Button>
              </form>
            ) : (
              <form onSubmit={entrarComCodigo} className="space-y-4">
                <button type="button" onClick={() => setCodigoEnviadoPara(null)} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
                  <ArrowLeft className="h-4 w-4" /> Trocar número
                </button>
                <p className="text-sm text-gray-600">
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
                <Button type="submit" className="w-full bg-green-600 hover:bg-green-700" loading={loading} size="lg" disabled={codigo.length !== 6}>
                  Entrar
                </Button>
                <button
                  type="button"
                  disabled={reenviarEm > 0 || loading}
                  onClick={() => pedirCodigo(undefined, true)}
                  className="w-full text-sm text-blue-700 disabled:text-gray-400"
                >
                  {reenviarEm > 0 ? `Reenviar código em ${reenviarEm}s` : 'Não recebi — enviar um novo código'}
                </button>
              </form>
            )
          ) : (
            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">E-mail</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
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
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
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
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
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

        <p className="text-center text-blue-400 text-xs mt-6">
          🍀 Gestão de Apostas © {new Date().getFullYear()}
        </p>
      </div>
    </div>
  )
}
