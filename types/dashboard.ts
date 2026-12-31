// Modelo de apresentação do Dashboard (montado em /api/dashboard; não corresponde a tabelas)

/** Situação calculada a partir do status real do bolão, do prazo, do resultado da Caixa e da conferência. */
export type SituacaoConcurso =
  | 'aberto' | 'aguardando_sorteio' | 'aguardando_resultado' | 'resultado_disponivel'
  | 'aguardando_conferencia' | 'em_conferencia' | 'conferido' | 'encerrado' | 'finalizado'

export interface DashboardSummary {
  activePools: number
  /** null = a consulta falhou (nunca trocar por zero) */
  registeredGames: number | null
  participants: number | null
  /** Ausente para participante do WhatsApp */
  totalCollected?: number | null
}

export interface FinancialSummary {
  expectedAmount: number
  receivedAmount: number
  pendingAmount: number
  confirmedParticipants: number
  pendingParticipants: number
  receiptPercentage: number
}

export interface TimelineStep {
  id: string
  title: string
  description?: string
  status: 'completed' | 'in_progress' | 'waiting' | 'pending' | 'error' | 'unavailable'
  completedAt?: string
}

export interface ContestSummary {
  poolId: number
  modality: string
  contestNumber: string
  specialName?: string
  estimatedPrize: number
  drawDate: string
  drawTime: string | null
  /** Instante do sorteio; null quando o bolão não tem horário cadastrado */
  drawAt: string | null
  registrationDeadline: string | null
  acceptsBets: boolean
  shareValue: number
  totalGames: number | null
  totalParticipants: number | null
  /** Ausente para participante do WhatsApp */
  totalCollected?: number | null
  status: SituacaoConcurso
  /** Só para administradores */
  financial?: FinancialSummary
  timeline: TimelineStep[]
}

/** Jogos registrados juntos (mesmo comprovante) */
export interface MyGamesLot {
  receiptId: number
  modality: string
  contestNumber: string
  games: { id: number; participant: string; numbers: string; paid: boolean }[]
}

export interface ServiceStatus {
  id: string
  name: string
  status: 'online' | 'offline' | 'running' | 'waiting' | 'error' | 'unavailable'
  detail?: string
  lastExecution?: string
  nextExecution?: string
}

export interface DashboardFilters {
  modality: string
  contest: string
  poolId: string
  status: 'ativos' | 'encerrado' | 'sorteado' | 'todos'
}

export interface PoolOption { id: number; modality: string; contest: string; name: string; status: string }

export interface DashboardData {
  admin: boolean
  /** Login por e-mail (participante do WhatsApp não acessa a Conferência) */
  emailLogin: boolean
  summary: DashboardSummary
  contests: ContestSummary[]
  /** Só para administradores */
  services?: ServiceStatus[]
  /** Só para participante do WhatsApp; null = a consulta falhou */
  myGames?: MyGamesLot[] | null
  options: PoolOption[]
  updatedAt: string
}
