-- Prueba integral multinivel (28-nov-2026): el catálogo de mazos seguía dando
-- por hecho el HSK 2 («HSK 1: la base que el HSK 2 da por sabida», «HSK 3, para
-- cuando termines el 2»). En una app por niveles cada mazo se describe solo.
--
-- Cubre:
--   1. las plantillas por nivel sólo hablan de su nivel;
--   2. no queda ningún mazo con las descripciones antiguas.
--
-- Ejecutar sobre una base Supabase ya migrada:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/deck_catalog_levels.sql

begin;

do $$
declare
  v_bad text;
  v_old int;
begin
  select string_agg(t.slug || ': ' || t.description, ' | ')
  into v_bad
  from public.deck_templates t
  where t.hsk_level is not null
    and (
      t.description ~ 'termines el [0-9]'
      or exists (
        select 1
        from regexp_matches(t.description, 'HSK ([0-9])', 'g') as m
        where m[1]::int <> t.hsk_level
      )
    );

  if v_bad is not null then
    raise exception 'plantillas que hablan de otro nivel: %', v_bad;
  end if;

  select count(*) into v_old
  from public.decks
  where description in (
    'Las 300 palabras de HSK 1: la base que el HSK 2 da por sabida.',
    'El vocabulario de HSK 3, para cuando termines el 2.'
  );

  if v_old > 0 then
    raise exception 'quedan % mazos con la descripción antigua', v_old;
  end if;
end $$;

rollback;
