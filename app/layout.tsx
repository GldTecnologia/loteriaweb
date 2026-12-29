import type { Metadata, Viewport } from 'next'
import './globals.css'
import { ToastProvider } from '@/components/ui/toast'

export const metadata: Metadata = {
  title: 'Gestão de Apostas',
  description: 'Sistema de gestão de apostas de loteria',
  applicationName: 'Gestão de Apostas',
  appleWebApp: { capable: true, title: 'Apostas', statusBarStyle: 'default' },
  icons: {
    icon: [{ url: '/icon-192.png?v=2', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/apple-touch-icon.png?v=2', sizes: '180x180' }],
  },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  themeColor: '#1e3a8a',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className="h-full">
      <body className="h-full bg-slate-50">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  )
}
