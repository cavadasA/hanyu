-- 13 palabras de HSK 1 y 2 no tenían glosa española y la tarjeta enseñaba la
-- inglesa (面 «face; side; surface; aspect; top», 和, 会, 点…) aunque el idioma
-- de las glosas fuera el español. El seed ya las trae; esto las añade en las
-- bases creadas antes, sin pisar una glosa que ya exista.

update public.words w set meaning_es = v.meaning_es
from (values
  ('本', 'běn', 1, 'clasificador de libros y cuadernos; raíz; origen; propio'),
  ('点', 'diǎn', 1, 'en punto (hora: 三点, las tres); punto; un poco; pedir (comida)'),
  ('和', 'hé', 1, 'y; con'),
  ('会', 'huì', 1, 'saber (hacer algo aprendido); poder; ser probable que'),
  ('两', 'liǎng', 1, 'dos (delante de un clasificador); ambos'),
  ('喂', 'wèi', 1, '¡oiga!; ¿diga? (al teléfono); dar de comer'),
  ('有一点儿', 'yǒudiǎnr', 1, 'un poco; algo (sobre todo con algo negativo)'),
  ('别', 'bié', 2, 'no (en órdenes: 别走, no te vayas); otro; separarse'),
  ('打', 'dǎ', 2, 'pegar; golpear; hacer (打电话, llamar por teléfono; 打球, jugar a la pelota)'),
  ('等', 'děng', 2, 'esperar; cuando; hasta que'),
  ('过去', 'guòqù', 2, 'pasado; antes; pasar (hacia allá)'),
  ('面', 'miàn', 2, 'lado; cara; superficie (en palabras de lugar: 上面, 里面)'),
  ('站', 'zhàn', 2, 'estación; parada')
) as v(hanzi, pinyin, hsk_level, meaning_es)
where w.hanzi = v.hanzi and w.pinyin = v.pinyin and w.hsk_level = v.hsk_level
  and (w.meaning_es is null or w.meaning_es = '');
