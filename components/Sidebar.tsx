'use client'

import Link from 'next/link'
import { InstalarApp } from './InstalarApp'
import LotteryLogo from './LotteryLogo'
import * as Tooltip from '@radix-ui/react-tooltip'
import { MenuConta } from './layout/MenuConta'
import { useSessao } from '@/hooks/useSessao'
import { usePathname, useRouter } from 'next/navigation'
import {
  LayoutDashboard, Ticket, ListChecks, MessageCircle, FileText, Settings, LogOut, Menu, X, Layers,
  CalendarCheck, Clock, Users, Megaphone, PanelLeft, type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { useState, useEffect, type ReactElement } from 'react'

// curto: nome usado na barra do celular
// emailOnly: some para quem entrou pelo WhatsApp (participante sem login de e-mail)
interface ItemNav { href: string; label: string; curto: string; icon: LucideIcon; adminOnly?: boolean; emailOnly?: boolean }

const NAV: { grupo: string; itens: ItemNav[] }[] = [
  { grupo: 'Principal', itens: [
    { href: '/dashboard',     label: 'Dashboard',       curto: 'Início',      icon: LayoutDashboard },
    { href: '/jogos',         label: 'Incluir Jogos',   curto: 'Jogos',       icon: Ticket },
    { href: '/conferencia',   label: 'Conferência',     curto: 'Conferir',    icon: ListChecks, emailOnly: true },
    { href: '/relatorios',    label: 'Relatórios',      curto: 'Relatórios',  icon: FileText },
  ] },
  { grupo: 'Gestão', itens: [
    { href: '/boloes',        label: 'Bolões',          curto: 'Bolões',      icon: Layers,        adminOnly: true },
    { href: '/participantes', label: 'Participantes',   curto: 'Pessoas',     icon: Users,         adminOnly: true },
    { href: '/jogos-mensal',  label: 'Ag. Conferência', curto: 'Agendar',     icon: CalendarCheck, adminOnly: true },
    { href: '/agendador',     label: 'Agendador',       curto: 'Horários',    icon: Clock,         adminOnly: true },
  ] },
  { grupo: 'Sistema', itens: [
    { href: '/mensagens',     label: 'Mensagens',       curto: 'Mensagens',   icon: Megaphone,     adminOnly: true },
    { href: '/whatsapp',      label: 'WhatsApp',        curto: 'WhatsApp',    icon: MessageCircle,    adminOnly: true },
    { href: '/configuracoes', label: 'Configurações',   curto: 'Ajustes',     icon: Settings,      adminOnly: true },
  ] },
]

/** Nome do item ao passar o mouse, só quando o menu mostra apenas ícones. */
function Dica({ texto, children }: { texto: string; children: ReactElement }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content side="right" sideOffset={8} className="z-50 hidden rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white trilho:block">
          {texto}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

/** Notebook: recolhe ou expande o menu lateral e lembra a escolha. */
function alternarMenu() {
  const recolher = document.documentElement.dataset.menu !== 'recolhido'
  if (recolher) document.documentElement.dataset.menu = 'recolhido'
  else delete document.documentElement.dataset.menu
  try { localStorage.setItem('menu_recolhido', recolher ? '1' : '0') } catch { /* sem armazenamento: vale só nesta visita */ }
}

export function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const sessao = useSessao()

  useEffect(() => {
    if (!open) return
    const fechar = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', fechar)
    return () => window.removeEventListener('keydown', fechar)
  }, [open])

  const grupos = NAV
    .map(g => ({ ...g, itens: g.itens.filter(i => (!i.adminOnly || sessao?.admin) && (!i.emailOnly || sessao?.porEmail)) }))
    .filter(g => g.itens.length)
  const ativo = (href: string) => pathname === href || pathname.startsWith(href + '/')
  const atual = grupos.flatMap(g => g.itens).find(i => ativo(i.href))

  async function handleLogout() {
    const supabase = createClient()
    // Só neste aparelho: o padrão do Supabase derruba a conta em todos os outros
    await supabase.auth.signOut({ scope: 'local' })
    await fetch('/api/acesso/sair', { method: 'POST' }).catch(() => {})
    sessionStorage.clear()
    router.push('/login')
  }

  // `trilho:` só vale no menu lateral; na gaveta os nomes aparecem sempre
  const menu = (gaveta: boolean) => {
    const linha = cn('relative flex min-h-11 w-full items-center gap-3 rounded-lg px-4 text-sm font-medium transition-colors duration-150', !gaveta && 'trilho:justify-center trilho:px-0')
    const nome = cn('truncate', !gaveta && 'trilho:sr-only')
    return (
      <>
        <nav aria-label="Menu" className={cn('flex-1 space-y-5 overflow-y-auto overflow-x-hidden px-3 py-4', !gaveta && 'trilho:space-y-2')}>
          {grupos.map(g => (
            <div key={g.grupo}>
              <p className={cn('mb-1.5 px-4 text-xs font-semibold uppercase tracking-wide text-slate-500', !gaveta && 'trilho:hidden')}>{g.grupo}</p>
              <div className="space-y-0.5">
                {g.itens.map(({ href, label, icon: Icon }) => (
                  <Dica key={href} texto={label}>
                    <Link
                      href={href}
                      aria-current={ativo(href) ? 'page' : undefined}
                      onClick={() => setOpen(false)}
                      className={cn(linha, ativo(href)
                        ? 'bg-[#EAF4FC] text-principal before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full before:bg-principal'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900')}
                    >
                      <Icon className="h-5 w-5 shrink-0" aria-hidden />
                      <span className={nome}>{label}</span>
                    </Link>
                  </Dica>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="space-y-1 border-t border-slate-200 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <div className={cn(!gaveta && 'trilho:hidden')}><InstalarApp /></div>
          <Dica texto="Sair">
            <button type="button" onClick={handleLogout} className={cn(linha, 'text-slate-600 hover:bg-slate-100 hover:text-slate-900')}>
              <LogOut className="h-5 w-5 shrink-0" aria-hidden />
              <span className={nome}>Sair</span>
            </button>
          </Dica>
        </div>
      </>
    )
  }

  const botaoMenu = 'h-10 w-10 place-items-center rounded-lg text-white transition-colors hover:bg-white/10 focus-visible:outline-white'

  return (
    <Tooltip.Provider delayDuration={200}>
    <div className="no-print">
      {/* Cabeçalho, em todos os aparelhos */}
      <header className="fixed inset-x-0 top-0 z-40 border-b-2 border-destaque bg-[linear-gradient(90deg,#06254B_0%,#075E9F_100%)] pt-[env(safe-area-inset-top)] text-white">
        <div className="flex h-[62px] items-center gap-3 px-4 md:px-5">
          <LotteryLogo size={40} showText={false} className="md:hidden" />
          <p className="truncate font-semibold tracking-tight md:hidden">{atual?.label ?? 'Gestão de Apostas'}</p>
          <LotteryLogo horizontal size={40} className="hidden md:flex" textClassName="text-lg" />
          <button type="button" onClick={alternarMenu} aria-label="Recolher ou expandir o menu" title="Recolher ou expandir o menu" className={cn(botaoMenu, 'hidden lg:grid')}>
            <PanelLeft className="h-5 w-5" aria-hidden />
          </button>
          <button type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-label="Abrir menu" className={cn(botaoMenu, 'hidden md:grid lg:hidden')}>
            <PanelLeft className="h-5 w-5" aria-hidden />
          </button>
          <div className="ml-auto shrink-0"><MenuConta sessao={sessao} onSair={handleLogout} /></div>
        </div>
      </header>

      {/* Notebook: menu completo ou recolhido. Tablet: só ícones */}
      <aside className="fixed bottom-0 left-0 top-[calc(64px+env(safe-area-inset-top))] z-30 hidden w-[var(--menu)] flex-col border-r border-slate-200 bg-white transition-[width] duration-150 md:flex">
        {menu(false)}
      </aside>

      {/* Celular: barra de baixo */}
      <nav aria-label="Atalhos" className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        <div className="flex h-16">
          {grupos[0].itens.map(({ href, curto, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={ativo(href) ? 'page' : undefined}
              className={cn('flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium', ativo(href) ? 'text-blue-700 shadow-[inset_0_3px_0_var(--color-destaque)]' : 'text-slate-500')}
            >
              <Icon className="h-5 w-5" aria-hidden />
              {curto}
            </Link>
          ))}
          <button onClick={() => setOpen(true)} aria-expanded={open} className="flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium text-slate-500">
            <Menu className="h-5 w-5" aria-hidden />
            Menu
          </button>
        </div>
      </nav>

      {/* Menu completo em gaveta (celular e tablet) */}
      {open && <div className="fixed inset-0 z-50 bg-slate-950/60 lg:hidden" onClick={() => setOpen(false)} />}
      <aside
        inert={!open}
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-white pt-[env(safe-area-inset-top)] transition-transform duration-200 lg:hidden',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 shrink-0 items-center gap-3 bg-marca pl-4 pr-3 text-white">
          <LotteryLogo horizontal size={40} className="flex-1" textClassName="text-base" />
          <button onClick={() => setOpen(false)} aria-label="Fechar menu" className="grid h-10 w-10 place-items-center rounded-lg text-white hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>
        {menu(true)}
      </aside>
    </div>
    </Tooltip.Provider>
  )
}
