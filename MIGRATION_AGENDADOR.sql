-- ══════════════════════════════════════════════════════════════════
--  MIGRATION — Agendador da conferência (substitui o cron do Linux)
--  Execute no Supabase SQL Editor. Pode rodar mais de uma vez.
-- ══════════════════════════════════════════════════════════════════

create table if not exists public.agendador_conferencia (
  id               int primary key default 1 check (id = 1),   -- linha única
  ativo            boolean not null default true,
  dias_semana      text    not null default '0,1,2,3,4,5,6',    -- 0=dom … 6=sáb
  hora_inicio      text    not null default '21:30',            -- janela da noite (HH:MM, Brasília)
  hora_fim         text    not null default '23:59',
  intervalo_min    int     not null default 10 check (intervalo_min between 1 and 180),
  repescagem_ate   text    not null default '12:00',            -- manhã seguinte: continua até essa hora ('' = desliga)
  ultima_execucao  timestamptz,
  ultima_origem    text,
  ultimo_resumo    jsonb,
  updated_at       timestamptz not null default now()
);

insert into public.agendador_conferencia (id) values (1) on conflict (id) do nothing;

-- Só o servidor (service role) lê/escreve
alter table public.agendador_conferencia enable row level security;

-- Parte 2: vários agendamentos (ex.: Seg a Qui 22:30, Sexta 21:30, Domingo 14:00)
alter table public.agendador_conferencia add column if not exists agendamentos jsonb;
