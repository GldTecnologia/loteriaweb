-- Inclusão de jogos só pelo servidor (rota POST /api/jogos).
-- Rodar no SQL Editor do Supabase DEPOIS de publicar a versão que tem essa rota:
-- na versão anterior o navegador grava direto, e a inclusão pararia de funcionar.
--
-- Remove só a permissão de INSERIR em jogos. Leitura, alteração e exclusão continuam como estão.
-- O servidor usa a service_role, que não depende dessas permissões.

do $$
declare p record;
begin
  for p in select policyname from pg_policies
           where schemaname = 'public' and tablename = 'jogos' and cmd = 'INSERT'
  loop
    execute format('drop policy %I on public.jogos', p.policyname);
  end loop;
end $$;

alter table public.jogos enable row level security;

-- Conferência: não pode sobrar linha com cmd = INSERT nem ALL
select policyname, cmd, roles from pg_policies where schemaname = 'public' and tablename = 'jogos';

-- Para desfazer:
-- create policy "Inserção autenticada jogos" on public.jogos for insert with check (true);
