-- ══════════════════════════════════════════════════════════════════
--  Leitura só pelo servidor.
--
--  ⚠️ Rodar no SQL Editor do Supabase SÓ DEPOIS de publicar a versão que consulta
--  pelas rotas /api/jogos, /api/boloes, /api/chave-pix e /api/conferencia.
--  Antes disso, as telas e o Dashboard ainda leem com a chave pública e ficariam vazios.
--
--  Retira da chave pública (anon) e de quem faz login (authenticated) o direito de ler
--  nome, telefone, chave PIX e demais dados. O servidor usa a service_role, que não é
--  afetada. O login por e-mail também não. Pode rodar mais de uma vez.
-- ══════════════════════════════════════════════════════════════════

revoke select on
  public.jogos, public.boloes, public.chave_pix,
  public.jogos_mensal, public.grupo_bolao, public.apuracao_mensal
from public, anon, authenticated;

-- Tabela antiga, não usada pelo sistema: fecha leitura e gravação
revoke all on public.tokens_acesso from public, anon, authenticated;

-- Conferência: "publico_le" e "login_le" devem dar false, e "servidor_le" true.
-- Traz todas as tabelas: se outra aparecer com publico_le = true e rls = false, está aberta.
select c.relname as tabela,
  has_table_privilege('anon', c.oid, 'select')          as publico_le,
  has_table_privilege('authenticated', c.oid, 'select') as login_le,
  has_table_privilege('service_role', c.oid, 'select')  as servidor_le,
  c.relrowsecurity                                      as rls
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
order by publico_le desc, tabela;

-- Para desfazer:
-- grant select on public.jogos, public.boloes, public.chave_pix,
--   public.jogos_mensal, public.grupo_bolao, public.apuracao_mensal to anon, authenticated;
