'use client'

import Link from 'next/link'
import { InstalarApp } from './InstalarApp'
import { Marca } from './Marca'
import { usePathname, useRouter } from 'next/navigation'
import {
  LayoutDashboard, Ticket, ListChecks, Smartphone, FileText, Settings, LogOut, Menu, X, Layers,
  CalendarCheck, Clock, Users, Megaphone, type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { useState, useEffect } from 'react'
import { isAdminEmail } from '@/lib/auth'

// curto: nome usado no trilho do tablet e na barra do celular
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
    { href: '/whatsapp',      label: 'WhatsApp',        curto: 'WhatsApp',    icon: Smartphone,    adminOnly: true },
    { href: '/configuracoes', label: 'Configurações',   curto: 'Ajustes',     icon: Settings,      adminOnly: true },
  ] },
]

export function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [logadoEmail, setLogadoEmail] = useState(false)

  useEffect(() => {
    createClient().auth.getUser().then(({ data }) => {
      setIsAdmin(isAdminEmail(data.user?.email))
      setLogadoEmail(!!data.user)
    })
  }, [])

  useEffect(() => {
    if (!open) return
    const fechar = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', fechar)
    return () => window.removeEventListener('keydown', fechar)
  }, [open])

  const grupos = NAV
    .map(g => ({ ...g, itens: g.itens.filter(i => (!i.adminOnly || isAdmin) && (!i.emailOnly || logadoEmail)) }))
    .filter(g => g.itens.length)
  const ativo = (href: string) => pathname === href || pathname.startsWith(href + '/')
  const atual = grupos.flatMap(g => g.itens).find(i => ativo(i.href))

  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    await fetch('/api/acesso/sair', { method: 'POST' }).catch(() => {})
    sessionStorage.clear()
    router.push('/login')
  }

  const menuCompleto = (
    <>
      <nav aria-label="Menu" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {grupos.map(g => (
          <div key={g.grupo}>
            <p className="mb-1 px-3 text-xs font-medium text-slate-500">{g.grupo}</p>
            <div className="space-y-0.5">
              {g.itens.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={ativo(href) ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                  className={cn(
                    'flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    ativo(href) ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  )}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
                  {label}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="space-y-1 border-t border-slate-200 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <InstalarApp />
        <button
          onClick={handleLogout}
          className="flex min-h-10 w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <LogOut className="h-[18px] w-[18px] shrink-0" aria-hidden />
          Sair
        </button>
      </div>
    </>
  )

  return (
    <div className="no-print">
      {/* Cabeçalho, em todos os aparelhos */}
      <header className="fixed inset-x-0 top-0 z-40 border-b-[3px] border-destaque bg-blue-700 pt-[env(safe-area-inset-top)] text-white">
        <div className="flex h-14 items-center gap-3 px-4 md:px-5">
          <Marca className="h-9 w-9 shrink-0" />
          <p className="truncate text-base font-semibold tracking-tight md:text-lg">
            <span className="md:hidden">{atual?.label ?? 'Gestão de Apostas'}</span>
            <span className="hidden md:inline">Gestão de Apostas</span>
          </p>
          <p className="ml-auto hidden text-xs text-blue-100 md:block">Sistema independente, sem vínculo com a CAIXA</p>
        </div>
      </header>

      {/* Notebook: menu completo */}
      <aside className="fixed bottom-0 left-0 top-[59px] z-30 hidden w-60 flex-col border-r border-slate-200 bg-white lg:flex">
        {menuCompleto}
      </aside>

      {/* Tablet: trilho com ícone e nome curto */}
      <aside className="fixed bottom-0 left-0 top-[calc(59px+env(safe-area-inset-top))] z-30 hidden w-20 flex-col border-r border-slate-200 bg-white md:flex lg:hidden">
        <nav aria-label="Menu" className="flex-1 space-y-1 overflow-y-auto p-2">
          {grupos.flatMap(g => g.itens).map(({ href, label, curto, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              title={label}
              aria-current={ativo(href) ? 'page' : undefined}
              className={cn(
                'flex flex-col items-center gap-1 rounded-lg py-2 text-[11px] font-medium transition-colors',
                ativo(href) ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-100',
              )}
            >
              <Icon className="h-5 w-5" aria-hidden />
              {curto}
            </Link>
          ))}
        </nav>
        <button onClick={() => setOpen(true)} aria-expanded={open} className="m-2 flex flex-col items-center gap-1 rounded-lg py-2 text-[11px] font-medium text-slate-600 hover:bg-slate-100">
          <Menu className="h-5 w-5" aria-hidden />
          Menu
        </button>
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
        <div className="flex h-16 shrink-0 items-center gap-3 bg-blue-700 pl-5 pr-3">
          <Marca className="h-9 w-9 shrink-0" />
          <p className="flex-1 font-semibold tracking-tight text-white">Gestão de Apostas</p>
          <button onClick={() => setOpen(false)} aria-label="Fechar menu" className="grid h-10 w-10 place-items-center rounded-lg text-white hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>
        {menuCompleto}
      </aside>
    </div>
  )
}
