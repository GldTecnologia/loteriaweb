'use client'

import { useEffect, useState } from 'react'
import { Smartphone, Share, PlusSquare, X } from 'lucide-react'

// Evento do Chrome/Android (não tipado no DOM padrão)
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const g = globalThis as unknown as { _pwaPrompt?: BeforeInstallPromptEvent | null }

// Captura cedo: o evento dispara uma vez, às vezes antes do componente montar
if (typeof window !== 'undefined' && !('_pwaListener' in window)) {
  Object.defineProperty(window, '_pwaListener', { value: true })
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); g._pwaPrompt = e as BeforeInstallPromptEvent })
  window.addEventListener('appinstalled', () => { g._pwaPrompt = null })
}

function jaInstalado() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
}
const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent)

/** Botão "Instalar app" (PWA). Some quando já está instalado. */
export function InstalarApp({ className = '' }: { className?: string }) {
  const [visivel, setVisivel] = useState(false)
  const [ios, setIos] = useState(false)
  const [ajudaIos, setAjudaIos] = useState(false)

  useEffect(() => {
    if (jaInstalado()) return
    const i = ehIOS()
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIos(i)
    if (i || g._pwaPrompt) setVisivel(true)
    const onPrompt = () => setVisivel(true)
    const onInstalado = () => setVisivel(false)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalado)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalado)
    }
  }, [])

  if (!visivel) return null

  async function instalar() {
    if (ios) { setAjudaIos(true); return }
    const p = g._pwaPrompt
    if (!p) return
    await p.prompt()
    const { outcome } = await p.userChoice
    if (outcome === 'accepted') { g._pwaPrompt = null; setVisivel(false) }
  }

  return (
    <>
      <button
        onClick={instalar}
        className={`flex items-center gap-3 w-full px-3 py-2.5 min-h-10 rounded-lg text-sm font-medium bg-blue-50 text-blue-800 hover:bg-blue-100 transition-all ${className}`}
      >
        <Smartphone className="h-4 w-4 shrink-0" />
        Instalar app
      </button>

      {ajudaIos && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-end sm:items-center justify-center p-4" onClick={() => setAjudaIos(false)}>
          <div className="bg-white rounded-2xl p-5 w-full max-w-sm space-y-4 text-slate-800" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <p className="font-bold text-lg">Instalar no iPhone</p>
              <button onClick={() => setAjudaIos(false)} className="text-slate-400"><X className="h-5 w-5" /></button>
            </div>
            <ol className="space-y-3 text-sm">
              <li className="flex gap-3 items-center">
                <span className="h-7 w-7 rounded-full bg-blue-100 text-blue-800 font-bold flex items-center justify-center shrink-0">1</span>
                <span>Abra este site no <b>Safari</b> e toque em <Share className="inline h-4 w-4 text-blue-600" /> <b>Compartilhar</b></span>
              </li>
              <li className="flex gap-3 items-center">
                <span className="h-7 w-7 rounded-full bg-blue-100 text-blue-800 font-bold flex items-center justify-center shrink-0">2</span>
                <span>Escolha <PlusSquare className="inline h-4 w-4 text-blue-600" /> <b>Adicionar à Tela de Início</b></span>
              </li>
              <li className="flex gap-3 items-center">
                <span className="h-7 w-7 rounded-full bg-blue-100 text-blue-800 font-bold flex items-center justify-center shrink-0">3</span>
                <span>Toque em <b>Adicionar</b>. O ícone aparece na sua tela.</span>
              </li>
            </ol>
          </div>
        </div>
      )}
    </>
  )
}
