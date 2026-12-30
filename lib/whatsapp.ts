import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestWaWebVersion,
  makeCacheableSignalKeyStore,
} from '@whiskeysockets/baileys'
import { Boom } from '@hapi/boom'
import pino from 'pino'
import QRCode from 'qrcode'
import { EventEmitter } from 'events'
import os from 'os'
import path from 'path'

type WASocket = ReturnType<typeof makeWASocket>

interface WASingleton {
  sock: WASocket | null
  isReady: boolean
  qrDataUrl: string | null
  events: EventEmitter
  init: boolean
}

declare global {
  // eslint-disable-next-line no-var
  var _wa: WASingleton | undefined
}

// Armazenado fora do projeto para não interferir no file tracing do Next.js
function getAuthPath(): string {
  return process.env.WA_AUTH_PATH || path.join(os.homedir(), '.wa-loteria-auth')
}

function wa(): WASingleton {
  if (!global._wa) {
    global._wa = { sock: null, isReady: false, qrDataUrl: null, events: new EventEmitter(), init: false }
  }
  return global._wa
}

export function getQrDataUrl() { return wa().qrDataUrl }
export function getSock() { return wa().isReady ? wa().sock : null }
export function getWaStatus()  { return { conectado: wa().isReady } }

export async function iniciarWhatsApp() {
  const s = wa()
  if (s.init) return
  s.init = true

  const logger   = pino({ level: 'silent' })
  const authPath = getAuthPath()
  let state: Awaited<ReturnType<typeof useMultiFileAuthState>>['state']
  let saveCreds: Awaited<ReturnType<typeof useMultiFileAuthState>>['saveCreds']
  try {
    const auth = await useMultiFileAuthState(authPath)
    state     = auth.state
    saveCreds = auth.saveCreds
  } catch (e) {
    s.init = false
    console.error('[WA] Falha ao ler auth state:', (e as Error).message)
    setTimeout(() => iniciarWhatsApp(), 10000)
    return
  }

  // Fallback para versão fixa caso a busca online falhe
  let version: [number, number, number] = [2, 3000, 1015901307]
  try {
    const res = await fetchLatestWaWebVersion()
    version = res.version
  } catch {
    console.warn('[WA] Não foi possível buscar versão do Baileys. Usando versão padrão.')
  }

  const sock = makeWASocket({
    version,
    logger,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger),
    },
    browser: ['Bolão Loteria', 'Chrome', '120.0.0'],
  })
  s.sock = sock

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      console.log('\n[WA] 📱 QR Code gerado — acesse /whatsapp para escanear\n')
      try {
        s.qrDataUrl = await QRCode.toDataURL(qr, { width: 300, margin: 2 })
        s.events.emit('qr', s.qrDataUrl)
      } catch (e) {
        console.error('[WA] Erro ao gerar QR:', (e as Error).message)
      }
    }

    if (connection === 'close') {
      s.isReady   = false
      s.qrDataUrl = null
      const code = lastDisconnect?.error instanceof Boom
        ? (lastDisconnect.error as Boom).output?.statusCode
        : null
      const loggedOut = code === DisconnectReason.loggedOut
      console.log(`[WA] 🔌 Conexão encerrada (código ${code}). Reconectando: ${!loggedOut}`)
      if (!loggedOut) {
        s.init = false
        setTimeout(() => iniciarWhatsApp(), 5000)
      } else {
        console.log('[WA] ❌ Sessão encerrada. Use a página /whatsapp para reconectar.')
      }
    }

    if (connection === 'open') {
      console.log('[WA] ✅ Conectado!\n')
      s.isReady   = true
      s.qrDataUrl = null
      s.events.emit('ready')

      try {
        const chats  = await sock.groupFetchAllParticipating()
        const grupos = Object.values(chats) as Array<{ subject: string; id: string }>
        if (grupos.length > 0) {
          console.log('━'.repeat(55))
          console.log('[WA] 📋 SEUS GRUPOS — copie o JID para o banco')
          console.log('━'.repeat(55))
          grupos.forEach((g, i) => {
            console.log(`${String(i + 1).padStart(2)}. ${g.subject}`)
            console.log(`    JID: ${g.id}`)
          })
          console.log('━'.repeat(55))
        }
      } catch (e) {
        console.log('[WA] ℹ️  Não foi possível listar grupos:', (e as Error).message)
      }
    }
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sock.ev.on('messages.upsert', ({ messages, type }: { messages: any[]; type: string }) => {
    for (const msg of messages) {
      if (!msg.key.fromMe && msg.message) {
        const jid  = msg.key.remoteJid as string
        const nome = msg.pushName || 'Desconhecido'
        const tipo = jid.endsWith('@g.us') ? 'GRUPO' : 'CONTATO'
        console.log(`[WA] 📨 [${tipo}] ${nome} — JID: ${jid}`)

        // Robô de pagamento: só mensagens novas (não histórico sincronizado)
        if (type === 'notify') {
          import('./roboPagamento')
            .then(m => m.processarMensagemRecebida(msg))
            .catch(e => console.error('[ROBO] Erro ao processar mensagem:', (e as Error).message))
        }
      }
    }
  })

  return sock
}

let gruposCache: { em: number; lista: { jid: string; nome: string }[] } | null = null

/** Grupos de que o número participa (cache de 1 min). null = WhatsApp desconectado. */
export async function listarGrupos(): Promise<{ jid: string; nome: string }[] | null> {
  const sock = getSock()
  if (!sock) return null
  if (gruposCache && Date.now() - gruposCache.em < 60_000) return gruposCache.lista
  try {
    const lista = Object.values(await sock.groupFetchAllParticipating()).map(g => ({ jid: g.id, nome: g.subject }))
    gruposCache = { em: Date.now(), lista }
    return lista
  } catch (e) {
    console.warn('[WA] Falha ao listar grupos:', (e as Error).message)
    return gruposCache?.lista ?? []
  }
}

export async function reiniciarWhatsApp() {
  const s = wa()
  if (s.sock) {
    try { await s.sock.logout() } catch {}
    s.sock = null
  }
  s.isReady   = false
  s.qrDataUrl = null
  s.init      = false
  gruposCache = null
  const { rm } = await import('fs/promises')
  try { await rm(getAuthPath(), { recursive: true, force: true }) } catch {}
  await iniciarWhatsApp()
}

export async function enviarMensagem(jid: string, texto: string) {
  const s = wa()
  if (!s.sock || !s.isReady) { console.error('[WA] ❌ Não conectado.'); return }
  try {
    await s.sock.sendMessage(jid, { text: texto })
    console.log(`[WA] 📤 Mensagem → ${jid}`)
  } catch (err) {
    console.error('[WA] ❌ Erro ao enviar:', (err as Error).message)
  }
}

/** Envia texto e diz se deu certo (para fluxos que precisam saber, ex.: código de acesso). */
export async function enviarMensagemConfirmada(jid: string, texto: string): Promise<boolean> {
  const s = wa()
  if (!s.sock || !s.isReady) return false
  try {
    await s.sock.sendMessage(jid, { text: texto })
    return true
  } catch (err) {
    console.error('[WA] ❌ Erro ao enviar:', (err as Error).message)
    return false
  }
}

export async function enviarImagemBuffer(jid: string, buffer: Buffer, caption = '') {
  const s = wa()
  if (!s.sock || !s.isReady) { console.error('[WA] ❌ Não conectado.'); return }
  try {
    await s.sock.sendMessage(jid, { image: buffer, caption })
    console.log(`[WA] 🖼️  Imagem → ${jid}`)
  } catch (err) {
    console.error('[WA] ❌ Erro ao enviar imagem:', (err as Error).message)
  }
}

/**
 * Descobre o JID do WhatsApp de um telefone (ex.: 5511999999999).
 * Resolve a questão do 9º dígito. Retorna null se o número não tem WhatsApp.
 */
export async function resolverJid(telefone: string): Promise<string | null> {
  const digits = (telefone || '').replace(/\D/g, '')
  if (!digits) return null
  const s = wa()
  if (!s.sock || !s.isReady) return `${digits}@s.whatsapp.net` // sem conexão: melhor palpite
  try {
    const r = await s.sock.onWhatsApp(digits)
    const achado = r?.find(x => x.exists)
    return achado ? achado.jid : null
  } catch (e) {
    console.warn('[WA] onWhatsApp falhou:', (e as Error).message)
    return `${digits}@s.whatsapp.net`
  }
}
