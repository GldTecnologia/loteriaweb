# Gestão de Apostas

Sistema de bolões de loteria: jogos, bolões mensais, conferência automática, cobrança e baixa de
pagamento pelo WhatsApp, comprovantes e app instalável (PWA).

- **Documentação geral:** [DOCUMENTACAO.md](DOCUMENTACAO.md)
- Robô de pagamento e leitura de comprovantes: [ROBO_PAGAMENTO.md](ROBO_PAGAMENTO.md)
- Agendador da conferência: [AGENDADOR.md](AGENDADOR.md)
- Estudo multi-cliente: [MULTI_TENANT.md](MULTI_TENANT.md)

## Rodar local

```bash
npm install
npm run dev      # http://localhost:3000
```

Variáveis em `.env.local` (Supabase, admins, SMTP). O robô e as rotas de servidor precisam de
`SUPABASE_SERVICE_ROLE_KEY` (nunca no git). Migrations: arquivos `MIGRATION_*.sql`, rodados no
SQL Editor do Supabase — ver seção 4 da documentação.

> Next.js 16: leia os guias em `node_modules/next/dist/docs/` antes de mexer (ver AGENTS.md).
