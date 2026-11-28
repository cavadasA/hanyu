-- Prueba integral multinivel (28-nov-2026): el catálogo de mazos seguía dando
-- por hecho el HSK 2 («HSK 1: la base que el HSK 2 da por sabida», «HSK 3, para
-- cuando termines el 2»). En una app por niveles cada mazo se describe solo.
-- Los mazos que copiaron la descripción de la plantilla se actualizan; los que
-- el usuario ha cambiado se quedan como están (igual que 2026112615).
with es(slug, old_description, description) as (
  values
    ('hsk1', 'Las 300 palabras de HSK 1: la base que el HSK 2 da por sabida.',
     'Las 300 palabras de HSK 1, desde la primera.'),
    ('hsk3', 'El vocabulario de HSK 3, para cuando termines el 2.',
     'Las 506 palabras nuevas de HSK 3.')
),
tpl as (
  update public.deck_templates t
  set description = es.description
  from es
  where t.slug = es.slug
  returning es.old_description, es.description
)
update public.decks d
set description = tpl.description
from tpl
where d.description = tpl.old_description;
