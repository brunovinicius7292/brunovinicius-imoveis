-- Legenda de cada foto do imóvel (editada no app do corretor).
-- Coluna opcional: as fotos atuais continuam como estão. As políticas de RLS
-- de `imovel_fotos` já valem para a coluna nova; não há mudança nelas.
alter table public.imovel_fotos add column if not exists legenda text;
