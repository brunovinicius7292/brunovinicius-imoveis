-- =============================================================================
-- Anúncio nos portais do Grupo OLX (OLX, ZAP Imóveis e Viva Real) via feed
-- VRSync (/feed/vrsync.xml).
--
--   anunciar_portais: o corretor escolhe quais imóveis vão para o feed (no
--                     máximo 40, conferido no app e no servidor). Todos os
--                     imóveis existentes começam fora da seleção (false).
--   cep:              o VRSync exige o CEP (PostalCode) em todos os anúncios e
--                     o cadastro não tinha esse campo. Opcional; os imóveis
--                     existentes ficam sem CEP até ele ser preenchido.
--
-- Aditiva e idempotente: não altera nenhum dado existente e pode rodar mais de
-- uma vez. Não mexe em RLS: as políticas atuais de `imoveis` já valem para as
-- colunas novas (visitante só lê imóvel publicado; corretor lê e grava tudo).
-- =============================================================================

alter table public.imoveis
  add column if not exists anunciar_portais boolean not null default false;

alter table public.imoveis
  add column if not exists cep text;

-- A seleção é pequena (até 40): índice parcial só com os marcados.
create index if not exists imoveis_anunciar_portais_idx
  on public.imoveis (id)
  where anunciar_portais;

-- Recarrega o cache de schema da API (PostgREST).
notify pgrst, 'reload schema';
