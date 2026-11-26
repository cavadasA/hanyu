-- Contratos del simulacro (planes 12 y 18): get_exam_form nunca entrega respuestas y
-- submit_exam_attempt corrige en servidor, por tipo de parte, con las no respondidas en
-- el total.
--
-- Ejecutar sobre una base Supabase ya migrada:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/exam_forms.sql

create extension if not exists pgtap;

begin;

select plan(22);

insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('f0000000-0000-0000-0000-000000000121', 'authenticated', 'authenticated', 'exam-a@example.com', now(), now()),
  ('f0000000-0000-0000-0000-000000000122', 'authenticated', 'authenticated', 'exam-b@example.com', now(), now());

-- Dos formas de prueba con una parte de imágenes (con ejemplo), una A/B/C y 书写 2.
insert into public.exam_form (level, code, content, timeline, media)
select 99, code, jsonb_build_object('code', code, 'level', 99, 'groups', jsonb_build_array(
  jsonb_build_object('slug', lower(code) || '-r1', 'part', 'R1', 'kind', 'image_match', 'images', '["a","b","c","d","e","f"]'::jsonb,
    'example', jsonb_build_object('stimulus', jsonb_build_object('zh', '我看书。', 'pinyin', 'wǒ kàn shū.'), 'answer', 0),
    'items', jsonb_build_array(
      jsonb_build_object('text', jsonb_build_object('zh', '她喝水。', 'pinyin', 'tā hē shuǐ.'), 'answer', 2),
      jsonb_build_object('text', jsonb_build_object('zh', '他吃饭。', 'pinyin', 'tā chī fàn.'), 'answer', 4))),
  jsonb_build_object('slug', lower(code) || '-r4', 'part', 'R4', 'kind', 'passage_choice', 'items', jsonb_build_array(
      jsonb_build_object('passage', jsonb_build_object('zh', '我在家。', 'pinyin', 'wǒ zài jiā.'),
        'question', jsonb_build_object('zh', '★ 他在：', 'pinyin', 'tā zài:'),
        'options', '[{"zh":"家","pinyin":"jiā"},{"zh":"学校","pinyin":"xuéxiào"},{"zh":"商店","pinyin":"shāngdiàn"}]'::jsonb,
        'answer', 0))),
  jsonb_build_object('slug', lower(code) || '-w2', 'part', 'W2', 'kind', 'handwrite', 'items', jsonb_build_array(
      jsonb_build_object('sentence', jsonb_build_object('zh', '我是（ ）生。', 'pinyin', 'wǒ shì xuéshēng.'), 'answer', '学')))
)), '[]'::jsonb, '{}'::jsonb
from (values ('A'), ('B')) as forms(code);

-- Una forma de nivel 6 (sin simulacro real) con las partes que añade el Plan 18: L4 (HSK 1) y 造句 (HSK 3).
insert into public.exam_form (level, code, content, timeline, media) values (6, 'A', jsonb_build_object(
  'code', 'A', 'level', 6, 'groups', jsonb_build_array(
    jsonb_build_object('slug', 'a-l4', 'part', 'L4', 'kind', 'audio_choice', 'items', jsonb_build_array(
      jsonb_build_object('audio', '[{"zh":"我在家。","speaker":"F"}]'::jsonb, 'question', '{"zh":"他在哪儿？","speaker":"M"}'::jsonb,
        'options', '[{"zh":"家"},{"zh":"学校"},{"zh":"商店"}]'::jsonb, 'answer', 0))),
    jsonb_build_object('slug', 'a-w2', 'part', 'W2', 'kind', 'sentence',
      'example', jsonb_build_object('word', '{"zh":"开心"}'::jsonb, 'answer', '他今天很开心。'),
      'items', jsonb_build_array(
        jsonb_build_object('word', '{"zh":"饱"}'::jsonb, 'answer', '我已经吃饱了。'),
        jsonb_build_object('word', '{"zh":"结婚"}'::jsonb, 'answer', '他们下个月结婚。'),
        jsonb_build_object('word', '{"zh":"地图"}'::jsonb, 'answer', '我们看看地图吧。'))))),
  '[]'::jsonb, '{}'::jsonb);
insert into public.exam_structure (hsk_level, source, total_minutes, answer_sheet_minutes, sections)
values (6, 'prueba', 40, 5, '[{"code":"listening","title":"听力","minutes":12,"parts":[]},{"code":"writing","title":"书写","minutes":20,"parts":[]}]'::jsonb);

select ok(public.exam_sentence_ok(' 我已经吃饱了。', '饱'), '造句: frase completa con la palabra');
select ok(
  not public.exam_sentence_ok('我饱了。', '饱') and not public.exam_sentence_ok('我已经吃饱了', '饱')
    and not public.exam_sentence_ok('我已经吃bao了。', '吃') and not public.exam_sentence_ok('我很饿了。', '饱'),
  '造句: corta, sin 。！？, con letras latinas o sin la palabra es fallo (sentence.ts)'
);

set local role authenticated;
set local "request.jwt.claim.sub" = 'f0000000-0000-0000-0000-000000000121';

select is(
  public.get_exam_form(6, null) -> 'structure',
  '{"total_minutes": 40, "answer_sheet_minutes": 5, "sections": [{"code": "listening", "title": "听力", "minutes": 12}, {"code": "writing", "title": "书写", "minutes": 20}]}'::jsonb,
  'get_exam_form entrega los minutos de la estructura del nivel'
);

select ok(
  not jsonb_path_exists(public.get_exam_form(6, null), '$.**.answer'),
  'ni la frase de referencia de 造句 llega antes de entregar'
);

select is(
  (public.submit_exam_attempt(jsonb_build_object(
    'level', 6, 'form_code', 'A', 'scope', 'full', 'started_at', now(),
    'answers', jsonb_build_object('a-l4', jsonb_build_array(0), 'a-w2', jsonb_build_array('我今天吃得很饱。', '我结婚。', null))
  )) -> 'part_scores'),
  '{"L4": {"correct": 1, "total": 1, "percent": 100}, "W2": {"correct": 1, "total": 3, "percent": 33}}'::jsonb,
  'L4 se corrige por índice y 造句 con la regla: una frase válida distinta de la referencia acierta'
);

select is(
  (select jsonb_agg(entry ->> 'reference' order by (entry ->> 'index')::int) from jsonb_array_elements(
    public.submit_exam_attempt(jsonb_build_object(
      'level', 6, 'form_code', 'A', 'scope', 'part', 'part_code', 'W2', 'started_at', now(), 'answers', '{}'::jsonb
    )) -> 'sentence_review') entry),
  '["我已经吃饱了。", "他们下个月结婚。", "我们看看地图吧。"]'::jsonb,
  'tras entregar, cada pregunta de 造句 trae su frase de referencia'
);

select lives_ok(
  $$ select public.submit_exam_attempt(jsonb_build_object(
       'level', 6, 'form_code', 'A', 'scope', 'part', 'part_code', 'L4', 'started_at', now(), 'answers', '{}'::jsonb)) $$,
  'una parte suelta L4 (HSK 1) se puede guardar'
);

select ok(
  not jsonb_path_exists(public.get_exam_form(99, null), '$.**.answer'),
  'get_exam_form no entrega ninguna clave answer'
);

select is(
  public.get_exam_form(99, null) #>> '{content,groups,0,example,shown_answer}',
  '0',
  'el ejemplo se entrega resuelto como shown_answer, como en el examen'
);

select is(public.get_exam_form(99, null) ->> 'code', 'A', 'sin intentos, la primera forma es la A');

select throws_ok(
  $$ select * from public.exam_form $$,
  '42501',
  null,
  'authenticated no puede leer exam_form directamente'
);

-- R1: una bien y una sin responder; R4 mal; W2 bien.
select is(
  (public.submit_exam_attempt(jsonb_build_object(
    'level', 99, 'form_code', 'A', 'scope', 'full', 'started_at', now(),
    'answers', jsonb_build_object('a-r1', jsonb_build_array(2, null), 'a-r4', jsonb_build_array(1), 'a-w2', jsonb_build_array('学'))
  )) ->> 'total_percent')::int,
  50,
  'submit_exam_attempt corrige en servidor: 2 de 4, con la no respondida en el total'
);

select is(
  (select part_scores -> 'R1' from public.exam_attempt where form_code = 'A' and level = 99),
  '{"correct": 1, "total": 2, "percent": 50}'::jsonb,
  'aciertos por parte: R1 1 de 2'
);

select is(
  (select section_scores -> 'writing' from public.exam_attempt where form_code = 'A' and level = 99),
  '{"correct": 1, "total": 1, "percent": 100}'::jsonb,
  '书写 2 compara el carácter escrito con el esperado'
);

select is(
  (select repeated from public.exam_attempt where form_code = 'A' and level = 99),
  false,
  'el primer intento completo de una forma no es repetido'
);

select is(public.get_exam_form(99, null) ->> 'code', 'B', 'hecha la A, la siguiente forma es la B');
select is(public.get_exam_form(99, 'A') ->> 'repeated', 'true', 'pedir la A ya hecha la marca como repetida');

select is(
  (public.submit_exam_attempt(jsonb_build_object(
    'level', 99, 'form_code', 'A', 'scope', 'full', 'started_at', now(), 'answers', '{}'::jsonb
  )) ->> 'repeated')::boolean,
  true,
  'repetir la forma A deja el intento marcado como repetido'
);

select is(
  (public.submit_exam_attempt(jsonb_build_object(
    'level', 99, 'form_code', 'B', 'scope', 'part', 'part_code', 'W2', 'started_at', now(),
    'answers', jsonb_build_object('b-w2', jsonb_build_array('好'))
  )) ->> 'total_percent')::int,
  0,
  'un carácter válido pero distinto del esperado es un fallo, y una parte suelta solo cuenta sus preguntas'
);

select is(public.get_exam_form(99, null) ->> 'code', 'B', 'practicar una parte suelta no cuenta como forma hecha');

select throws_ok(
  $$ insert into public.exam_attempt (level, form_code, scope, started_at, answers, section_scores, part_scores, total_percent)
     values (99, 'B', 'full', now(), '{}', '{}', '{}', 100) $$,
  '42501',
  null,
  'nadie se pone nota insertando un intento: solo submit_exam_attempt los crea'
);

set local "request.jwt.claim.sub" = 'f0000000-0000-0000-0000-000000000122';

select is(
  (select count(*)::int from public.exam_attempt),
  0,
  'un usuario no ve los intentos de otro'
);

select * from finish();

rollback;
