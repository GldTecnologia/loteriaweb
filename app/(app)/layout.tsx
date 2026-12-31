import { Sidebar } from '@/components/Sidebar'
import { InactivityGuard } from '@/components/InactivityGuard'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <InactivityGuard />
      <Sidebar />
      <main className="md:pl-20 lg:pl-60 print:p-0">
        <div className="mx-auto max-w-6xl px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-[calc(4.75rem+env(safe-area-inset-top))] sm:px-6 md:pb-10 md:pt-[calc(5.5rem+env(safe-area-inset-top))] lg:px-8 print:p-0">
          {children}
        </div>
      </main>
    </div>
  )
}
