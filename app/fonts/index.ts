// Fontes guardadas no projeto (licença OFL, subconjunto latino). Não usar next/font/google aqui:
// às vezes o Google devolve um endereço que o Turbopack não lê, e a compilação falha.
import localFont from 'next/font/local'

export const inter = localFont({ src: './inter-latin.woff2', weight: '100 900', variable: '--font-inter', display: 'swap' })
export const manrope = localFont({ src: './manrope-latin.woff2', weight: '700 800', variable: '--font-manrope', display: 'swap' })
export const poppins = localFont({ src: './poppins-latin-800.woff2', weight: '800', display: 'swap' })
