-- ══════════════════════════════════════════════════════════════════
--  MIGRATION — Mensagens agendadas para grupos do WhatsApp
--  Execute no Supabase SQL Editor. Pode rodar mais de uma vez.
-- ══════════════════════════════════════════════════════════════════

create table if not exists public.mensagens_agendadas (
  id           uuid primary key default gen_random_uuid(),
  titulo       text        not null,
  texto        text        not null,
  grupos       jsonb       not null default '[]',        -- [{ "jid": "...@g.us", "nome": "..." }]
  tipo         text        not null default 'semanal' check (tipo in ('semanal', 'datas')),
  dias_semana  text        not null default '',          -- semanal: 0=dom … 6=sáb
  data_fim     date,                                     -- semanal: último dia (vazio = sem fim)
  datas        jsonb       not null default '[]',        -- datas: ["2026-12-31", ...]
  horarios     jsonb       not null default '[]',        -- ["09:00", "18:00"] (Brasília)
  ativo        boolean     not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Um registro por mensagem + grupo + horário: o índice único impede envio repetido
create table if not exists public.mensagens_envios (
  id           uuid primary key default gen_random_uuid(),
  mensagem_id  uuid        not null references public.mensagens_agendadas(id) on delete cascade,
  jid          text        not null,
  grupo        text        not null default '',
  slot         text        not null,                     -- "2026-12-31 18:00" ou "manual:..."
  status       text        not null default 'enviando' check (status in ('enviando', 'enviado', 'erro')),
  detalhe      text,
  created_at   timestamptz not null default now(),
  unique (mensagem_id, jid, slot)
);
create index if not exists mensagens_envios_recentes on public.mensagens_envios (created_at desc);

-- Só o servidor (service role) lê/escreve
alter table public.mensagens_agendadas enable row level security;
alter table public.mensagens_envios    enable row level security;
