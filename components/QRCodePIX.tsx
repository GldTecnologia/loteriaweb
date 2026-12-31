'use client'

import { useEffect, useState } from 'react'
import { lerApi } from '@/lib/enviarApi'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { Copy, CheckCircle, X, QrCode, MessageCircle } from 'lucide-react'
import { Pix } from '@/lib/pix'
import QRCodeLib from 'qrcode'
import type { Jogo } from '@/types'
import { formatBRL, txidDoCodigo, valorLote } from '@/lib/utils'

export interface DadosPix { chave: string; tipo: string; nome: string; cidade: string }

interface QRCodePIXProps {
  jogo: Jogo
  /** Participantes distintos do lote (cada um paga 1 cota). Padrão: 1 */
  participantes?: number
  onClose?: () => void
}

export function QRCodePIX({ jogo, participantes = 1, onClose }: QRCodePIXProps) {
  const { toast } = useToast()
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [pixPayload, setPixPayload] = useState('')
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(true)

  const bolao = jogo.bolao
  const valor = bolao ? valorLote(bolao.valor_cota, participantes) : 0

  useEffect(() => {
    async function generate() {
      const chavePix = await lerApi<{ chavePix: DadosPix | null }>('/api/chave-pix').then(r => r.chavePix, () => null)

      if (!chavePix || !bolao) { setLoading(false); return }

      // Usa o código de autenticação como identificador do pagamento
      // txid aparece no comprovante do banco → o robô do WhatsApp usa para achar o lote
      const txid      = txidDoCodigo(jogo.codigo_autenticacao)
      const descricao = `Auth:${txid.slice(0, 16)}`  // visível no app do banco

      const pix = new Pix(
        chavePix.chave,
        descricao,
        chavePix.nome,
        chavePix.cidade,
        txid,
        valor
      )

      const payload = pix.getPayload()
      setPixPayload(payload)

      const url = await QRCodeLib.toDataURL(payload, {
        width: 280,
        margin: 2,
        color: { dark: '#1e3a8a', light: '#ffffff' },
      })
      setQrDataUrl(url)
      setLoading(false)
    }
    generate()
  }, [jogo, bolao, valor])

  async function copyPix() {
    await navigator.clipboard.writeText(pixPayload)
    setCopied(true)
    toast('Código PIX copiado!', 'success')
    setTimeout(() => setCopied(false), 3000)
  }

  if (!bolao) return null

  return (
    <div className="no-print rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center">
            <QrCode className="h-4 w-4 text-green-700" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900">Pagamento PIX</h3>
            <p className="text-xs text-slate-500">Escaneie para pagar sua cota</p>
          </div>
        </div>
        {onClose && (
          <button onClick={onClose} aria-label="Fechar" className="-m-2 p-2 text-slate-400 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-6">
        {/* QR Code */}
        <div className="shrink-0">
          {loading ? (
            <div className="w-40 h-40 bg-slate-100 rounded-xl flex items-center justify-center">
              <div className="w-6 h-6 border-2 border-blue-700 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : qrDataUrl ? (
            <div className="p-3 bg-white border-2 border-slate-100 rounded-xl shadow-inner">
              <img src={qrDataUrl} alt="QR Code PIX" className="w-36 h-36" />
            </div>
          ) : (
            <div className="w-40 h-40 bg-yellow-50 border border-yellow-200 rounded-xl flex items-center justify-center text-center p-3">
              <p className="text-xs text-yellow-700">Configure a chave PIX nas configurações</p>
            </div>
          )}
        </div>

        {/* Info */}
        <div className="flex-1 space-y-3 w-full">
          <div className="bg-slate-50 rounded-lg p-3">
            <p className="text-xs text-slate-500 font-medium">Valor a pagar</p>
            <p className="text-2xl font-bold text-green-700">{formatBRL(valor)}</p>
            {participantes > 1 && (
              <p className="text-xs text-slate-500">{participantes} participantes × {formatBRL(bolao.valor_cota)}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <p className="text-xs text-slate-500">Participante</p>
              <p className="font-semibold text-slate-900">{jogo.participante}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Sequência</p>
              <p className="font-semibold font-mono text-slate-900">#{jogo.sequencia}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Modalidade</p>
              <p className="font-semibold text-slate-900">{jogo.modalidade}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Concurso</p>
              <p className="font-semibold text-slate-900">#{bolao.concurso}</p>
            </div>
          </div>

          {pixPayload && (
            <Button
              variant="outline"
              className="w-full border-green-200 text-green-700 hover:bg-green-50"
              onClick={copyPix}
            >
              {copied ? (
                <><CheckCircle className="h-4 w-4" />Copiado!</>
              ) : (
                <><Copy className="h-4 w-4" />Copiar código PIX</>
              )}
            </Button>
          )}
        </div>
      </div>

      {jogo.telefone ? (
        <div className="mt-4 flex items-start gap-2 rounded-lg bg-green-50 border border-green-200 p-3 text-sm text-green-800">
          <MessageCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <p>
            Nosso robô vai te chamar no WhatsApp <strong>{formatarTelefone(jogo.telefone)}</strong>.
            Depois de pagar, <strong>envie o comprovante (print ou PDF) por lá</strong> e o pagamento é confirmado automaticamente.
          </p>
        </div>
      ) : (
        <p className="text-xs text-center text-slate-400 mt-4">
          Após o pagamento, o administrador confirmará sua participação.
        </p>
      )}
    </div>
  )
}

function formatarTelefone(t: string): string {
  const d = t.replace(/\D/g, '').replace(/^55/, '')
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return t
}
