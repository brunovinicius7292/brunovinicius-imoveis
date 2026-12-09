-- =============================================================================
-- Código do imóvel único (AP001, CA002...).
--
-- Índice único só para códigos preenchidos, sem diferenciar maiúsculas e sem
-- espaços nas pontas ("ap001" e "AP001 " contam como o mesmo código).
--
-- Antes de criar, confere se já existem códigos repetidos. Se existirem, NÃO
-- cria o índice e lista os repetidos na aba de mensagens (NOTICE). Nesse caso,
-- rode a renumeração no app (/corretor > Renumerar códigos) e depois rode
-- este arquivo de novo.
--
-- Idempotente: pode rodar mais de uma vez. Não altera nenhum dado e não mexe
-- em RLS.
-- =============================================================================

do $$
declare
  repetidos text;
begin
  select string_agg(format('%s (%s imóveis)', chave, quantidade), ', ' order by chave)
    into repetidos
  from (
    select upper(btrim(codigo)) as chave, count(*) as quantidade
    from public.imoveis
    where codigo is not null and btrim(codigo) <> ''
    group by upper(btrim(codigo))
    having count(*) > 1
  ) as r;

  if repetidos is not null then
    raise notice 'Índice único de código NÃO criado. Códigos repetidos: %', repetidos;
  else
    create unique index if not exists imoveis_codigo_unico_idx
      on public.imoveis (upper(btrim(codigo)))
      where codigo is not null and btrim(codigo) <> '';
    raise notice 'Índice único de código pronto (imoveis_codigo_unico_idx).';
  end if;
end $$;
