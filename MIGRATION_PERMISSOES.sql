-- ══════════════════════════════════════════════════════════════════
--  Gravação só pelo servidor. Substitui o antigo MIGRATION_JOGOS_SERVIDOR.sql.
--
--  Rodar no SQL Editor do Supabase DEPOIS de publicar a versão com as rotas
--  /api/boloes, /api/jogos/[id], /api/chave-pix e /api/jogos-mensal. Antes disso,
--  as telas e a conferência automática ainda gravam com a chave pública e parariam.
--
--  Retira da chave pública (anon) e de quem faz login (authenticated) o direito de
--  incluir, alterar e excluir. A LEITURA continua como está. O servidor usa a
--  service_role, que não é afetada. Pode rodar mais de uma vez.
-- ══════════════════════════════════════════════════════════════════

revoke insert, update, delete, truncate on
  public.jogos, public.boloes, public.chave_pix,
  public.jogos_mensal, public.grupo_bolao, public.apuracao_mensal
from public, anon, authenticated;

-- Conferência: todas as colunas "grava" devem dar false, e as demais true
select t as tabela,
  has_table_privilege('anon', 'public.' || t, 'insert, update, delete')          as anon_grava,
  has_table_privilege('authenticated', 'public.' || t, 'insert, update, delete') as login_grava,
  has_table_privilege('anon', 'public.' || t, 'select')                          as anon_le,
  has_table_privilege('service_role', 'public.' || t, 'insert')                  as servidor_grava
from unnest(array['jogos','boloes','chave_pix','jogos_mensal','grupo_bolao','apuracao_mensal']) as t;

-- Para desfazer:
-- grant insert, update, delete on public.jogos, public.boloes, public.chave_pix,
--   public.jogos_mensal, public.grupo_bolao, public.apuracao_mensal to anon, authenticated;
