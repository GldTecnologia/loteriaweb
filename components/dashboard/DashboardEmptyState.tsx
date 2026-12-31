import Link from 'next/link'
import { Layers, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Vazio } from '@/components/ui/pagina'
import { CARTAO } from './Painel'

export function DashboardEmptyState({ admin, filtrado, onLimpar }: { admin: boolean; filtrado: boolean; onLimpar: () => void }) {
  return (
    <div className={CARTAO}>
      <Vazio
        icone={Layers}
        titulo={filtrado ? 'Nenhum bolão encontrado com estes filtros.' : 'Nenhum bolão em andamento.'}
        acao={filtrado
          ? <Button variant="outline" onClick={onLimpar}>Limpar filtros</Button>
          : admin && <Button asChild><Link href="/boloes/novo"><Plus className="h-4 w-4" />Criar bolão</Link></Button>}
      />
    </div>
  )
}
