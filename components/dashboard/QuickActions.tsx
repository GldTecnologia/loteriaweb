import Link from 'next/link'
import { ChevronRight, FileText, Layers, ListChecks, Ticket, Users } from 'lucide-react'

export function QuickActions({ admin, porEmail }: { admin: boolean; porEmail: boolean }) {
  const acoes = [
    { href: '/boloes', nome: 'Gerenciar bolões', icone: Layers, visivel: admin },
    { href: '/jogos', nome: 'Incluir jogos', icone: Ticket, visivel: true },
    { href: '/conferencia', nome: 'Conferir resultados', icone: ListChecks, visivel: porEmail },
    { href: '/relatorios', nome: 'Consultar relatórios', icone: FileText, visivel: true },
    { href: '/participantes', nome: 'Gerenciar participantes', icone: Users, visivel: admin },
  ].filter(a => a.visivel)
  return (
    <ul className="-mx-2 space-y-1">
      {acoes.map(({ href, nome, icone: Icone }) => (
        <li key={href}>
          <Link href={href} className="group flex min-h-14 items-center gap-3 rounded-lg px-2 transition-colors duration-150 hover:bg-[#EAF4FC]">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#EAF4FC] text-principal group-hover:bg-white"><Icone className="h-5 w-5" aria-hidden /></span>
            <span className="min-w-0 flex-1 text-sm font-medium text-slate-900">{nome}</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-principal" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  )
}
