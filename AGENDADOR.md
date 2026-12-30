# Agendador da Conferência (dentro da plataforma)

Substitui o cron do Linux (`curl /api/executar` às 22:30 seg–sex e 14:00 dom).
Configuração na tela **Agendador** (admin) → tabela `agendador_conferencia` (`MIGRATION_AGENDADOR.sql`).

## Como funciona

- `instrumentation.ts` → `iniciarAgendador()` (`lib/agendador.ts`): verifica **a cada 1 minuto** se está na janela.
- **Vários agendamentos** (coluna `agendamentos jsonb`), cada um com dias, início, fim, intervalo e repescagem.
  Ex.: "Seg a Qui" 22:30–23:59 / "Sex" 21:30–23:59 / "Dom" 14:00–18:00. Vale o 1º da lista com janela aberta.
- **Janela:** nos dias do agendamento, de `hora_inicio` a `hora_fim`, roda a conferência a cada `intervalo_min`.
- **Repescagem:** se o resultado oficial não saiu, continua na manhã seguinte (00:00 até `repescagem_ate` do agendamento de ontem)
  usando **ontem** como dia de referência (respeita o `dias_sorteio` de cada grupo).
- **Feriados:** `conferir_feriados` em cada agendamento (dentro do jsonb, sem migration). Marcado, confere também em
  feriado nacional; desmarcado/ausente, pula os grupos normais (especiais sempre são conferidos). Na repescagem vale
  o feriado de ontem. "Executar agora" e `/api/executar` seguem os agendamentos ativos do dia de referência.
- Cada grupo continua respeitando `jogos_mensal.dias_sorteio` (ex.: `1,2,3,4,5,7` = seg–sex + domingo).
- Padrão (sem tabela/linha): ligado, todos os dias, 21:30–23:59, a cada 10 min, repescagem até 12:00.
- Formato antigo (colunas `dias_semana`, `hora_inicio`… da linha única) é lido como o 1º agendamento.
- Só liga em **produção** (`next start`). `CONFERENCIA_AGENDADOR=on|off` força.

## Conferência oficial

A Caixa publica as **dezenas antes do rateio**. `rateioPublicado()` (`lib/confAutomatico.ts`) só considera o
resultado oficial quando alguma faixa tem ganhadores **e** valor de prêmio. Até lá a situação fica
`aguardando_rateio`: nada é enviado, o concurso não avança e o **especial não é excluído**.

## Proteções

- `executarConferencia()` tem trava global: agendador, botão "Executar agora" e `/api/executar` nunca rodam juntos.
- Especial conferido é lembrado em memória (`modalidade|grupo|concurso`): se a exclusão falhar, não reenvia a cada tick.
- Cada execução grava `ultima_execucao`, `ultima_origem` e `ultimo_resumo` (situação por grupo) — exibidos na tela.

## Situações exibidas

| Situação | Significado |
|---|---|
| Conferido | Resultado oficial processado e enviado |
| Aguardando resultado | Caixa ainda não publicou o concurso |
| Aguardando rateio oficial | Dezenas publicadas, prêmios ainda não |
| Não é dia | `dias_sorteio` do grupo não inclui o dia de referência |
| Feriado | Feriado nacional e o agendamento não confere em feriados (só conferência normal) |
| Ignorado | Inativo, sem grupo/JID, sem concurso |
| Erro | Exceção ao processar o grupo |

Arquivos: `lib/agendador.ts`, `lib/agendadorJanela.ts` (regras de horário, sem dependências),
`app/api/agendador/route.ts` (GET/PUT/POST, só admin), `app/(app)/agendador/page.tsx`.
