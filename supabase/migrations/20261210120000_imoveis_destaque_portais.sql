-- =============================================================================
-- Destaque nos portais do Grupo OLX (feed VRSync, /feed/vrsync.xml).
--
--   destaque_portais: o corretor marca até 5 dos imóveis selecionados
--                     (anunciar_portais) para irem em destaque; o feed manda
--                     para eles o PublicationType de destaque (constante
--                     PUBLICATION_TYPE_DESTAQUE em lib/portais/limite.ts) e
--                     STANDARD para os demais. O limite é conferido no app e
--                     no servidor. Todos os imóveis existentes começam sem
--                     destaque (false).
--
-- Aditiva e idempotente: não altera nenhum dado existente e pode rodar mais de
-- uma vez. Não mexe em RLS: as políticas atuais de `imoveis` já valem para a
-- coluna nova (visitante só lê imóvel publicado; corretor lê e grava tudo).
-- =============================================================================

alter table public.imoveis
  add column if not exists destaque_portais boolean not null default false;

-- No máximo 5 marcados: índice parcial só com os destaques da seleção.
create index if not exists imoveis_destaque_portais_idx
  on public.imoveis (id)
  where destaque_portais and anunciar_portais;

-- Recarrega o cache de schema da API (PostgREST).
notify pgrst, 'reload schema';
