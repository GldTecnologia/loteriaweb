import { Sidebar } from '@/components/Sidebar'
import { InactivityGuard } from '@/components/InactivityGuard'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <InactivityGuard />
      <Sidebar />
      <div className="flex min-h-dvh flex-col transition-[padding] duration-150 md:pl-[var(--menu)] print:block print:p-0">
        <main className="flex-1">
          <div className="mx-auto max-w-6xl px-4 pb-6 pt-[calc(5rem+env(safe-area-inset-top))] has-[[data-largura=total]]:max-w-[1600px] sm:px-6 md:pt-[calc(6rem+env(safe-area-inset-top))] lg:px-8 print:p-0">
            {children}
          </div>
        </main>
        <footer className="no-print px-4 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-2 text-center text-xs text-[#94A3B8] md:pb-5">
          Sistema independente, sem vínculo com a CAIXA.
        </footer>
      </div>
    </div>
  )
}
