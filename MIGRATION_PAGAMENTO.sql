-- ══════════════════════════════════════════════════════════════════
--  MIGRATION — Robô de Pagamento (bolão aberto)
--  Execute no Supabase SQL Editor. Pode rodar mais de uma vez.
--  Detalhes: ROBO_PAGAMENTO.md
-- ══════════════════════════════════════════════════════════════════

create extension if not exists "pgcrypto";

-- 1. Telefone (WhatsApp) de quem registrou o lote
alter table public.jogos add column if not exists telefone text;

-- 2. Cobranças — uma por lote (codigo_autenticacao)
create table if not exists public.cobrancas (
  id                  uuid primary key default gen_random_uuid(),
  origem              text not null default 'bolao' check (origem in ('bolao','mensal')),
  codigo_autenticacao uuid,
  bolao_id            bigint references public.boloes(id) on delete set null,
  participante        text not null,
  telefone            text not null,
  wa_jid              text,
  valor               numeric(10,2) not null,
  txid                text not null,           -- vai no QR PIX e aparece no comprovante
  status              text not null default 'pendente'
                        check (status in ('pendente','aguardando_revisao','pago','cancelado')),
  mensagens_enviadas  int not null default 0,
  ultima_cobranca_em  timestamptz,
  pago_em             timestamptz,
  created_at          timestamptz not null default now()
);
create unique index if not exists uq_cobrancas_codigo on public.cobrancas (codigo_autenticacao) where codigo_autenticacao is not null;
create unique index if not exists uq_cobrancas_txid   on public.cobrancas (txid);
create index if not exists idx_cobrancas_status on public.cobrancas (status);
create index if not exists idx_cobrancas_jid    on public.cobrancas (wa_jid, status);

-- 3. Comprovantes recebidos pelo WhatsApp (auditoria + anti-reuso)
create table if not exists public.comprovantes (
  id              uuid primary key default gen_random_uuid(),
  cobranca_id     uuid references public.cobrancas(id) on delete set null,
  wa_jid          text not null,
  tipo_arquivo    text,
  arquivo_path    text,              -- caminho local onde o arquivo foi salvo no servidor
  texto_ocr       text,
  dados_extraidos jsonb,
  id_transacao    text,              -- E2E ID do PIX
  valor_lido      numeric(10,2),
  resultado       text check (resultado in ('aprovado','revisao','rejeitado')),
  motivo          text,
  created_at      timestamptz not null default now()
);
-- Mesmo comprovante (E2E) não pode ser aprovado duas vezes
create unique index if not exists uq_comprovantes_e2e_aprovado
  on public.comprovantes (id_transacao) where id_transacao is not null and resultado = 'aprovado';
create index if not exists idx_comprovantes_cobranca on public.comprovantes (cobranca_id);

-- 4. Segurança: RLS ligado SEM policies públicas.
--    Só o servidor (SUPABASE_SERVICE_ROLE_KEY) lê/escreve essas tabelas.
alter table public.cobrancas    enable row level security;
alter table public.comprovantes enable row level security;
