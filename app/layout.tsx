import type { Metadata, Viewport } from 'next'
import { Inter, Manrope } from 'next/font/google'
import './globals.css'
import { ToastProvider } from '@/components/ui/toast'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' })
const manrope = Manrope({ subsets: ['latin'], weight: ['700', '800'], variable: '--font-manrope', display: 'swap' })

// Aplica o menu recolhido antes da primeira pintura, para a tela não saltar
const MENU_SALVO = `try{if(localStorage.getItem('menu_recolhido')==='1')document.documentElement.dataset.menu='recolhido'}catch{}`

export const metadata: Metadata = {
  title: 'Gestão de Apostas',
  description: 'Sistema de gestão de apostas de loteria',
  applicationName: 'Gestão de Apostas',
  appleWebApp: { capable: true, title: 'Apostas', statusBarStyle: 'default' },
  icons: {
    icon: [{ url: '/icon-192.png?v=4', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/apple-touch-icon.png?v=4', sizes: '180x180' }],
  },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  themeColor: '#06254b',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`h-full ${inter.variable} ${manrope.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: MENU_SALVO }} /></head>
      <body className="h-full bg-background">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  )
}
