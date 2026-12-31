import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Gestão de Apostas',
    short_name: 'Apostas',
    description: 'Bolões, jogos, conferência e pagamentos',
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    lang: 'pt-BR',
    background_color: '#06254b',
    theme_color: '#06254b',
    icons: [
      { src: '/icon-192.png?v=4', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png?v=4', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png?v=4', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
