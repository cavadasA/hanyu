-- El catálogo de mazos se sembró en inglés («Foundation vocabulary, HSK level
-- 1.», «Everyday Greetings») y así aparecía en una app en español. Los mazos
-- que ya se añadieron copiaron nombre y descripción de la plantilla: se
-- traducen sólo si el usuario no los ha cambiado.
with es(slug, name_en, description_en, name, description) as (
  values
    ('hsk1', 'HSK 1', 'Foundation vocabulary, HSK level 1.',
     'HSK 1', 'Las 300 palabras de HSK 1: la base que el HSK 2 da por sabida.'),
    ('hsk2', 'HSK 2', 'HSK level 2 vocabulary.',
     'HSK 2', 'Las 203 palabras nuevas de HSK 2.'),
    ('hsk3', 'HSK 3', 'HSK level 3 vocabulary.',
     'HSK 3', 'El vocabulario de HSK 3, para cuando termines el 2.'),
    ('everyday-greetings', 'Everyday Greetings', 'Core greetings and polite phrases.',
     'Saludos del día a día', 'Saludos y frases de cortesía básicas.')
),
tpl as (
  update public.deck_templates t
  set name = es.name, description = es.description
  from es
  where t.slug = es.slug
  returning t.id, es.name_en, es.description_en, es.name, es.description
)
update public.decks d
set name = case when d.name = tpl.name_en then tpl.name else d.name end,
    description = case when d.description = tpl.description_en then tpl.description else d.description end
from tpl
where d.source_template_id = tpl.id;
