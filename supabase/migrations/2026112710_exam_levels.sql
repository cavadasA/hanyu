-- Simulacro por nivel (Plan 18): HSK 1 y HSK 3 junto al HSK 2.
--
-- El contenido de cada grupo trae ya su `kind` (el tipo de parte que declara la estructura
-- del nivel, scripts/lib/exam.js), y la corrección se decide por tipo, no por código de
-- parte: L2 es una parte de imágenes en HSK 2 y de respuestas impresas en HSK 1.
--   - handwrite: el carácter escrito igual al esperado;
--   - sentence (造句, HSK 3): exam_sentence_ok, la misma regla que
--     packages/domain/src/exam/sentence.ts;
--   - el resto: el índice de la opción.
-- get_exam_form entrega además la estructura del nivel (minutos por sección y hoja de
-- respuestas), que la app usa para las fases en vez de los minutos fijos del HSK 2.

-- HSK 1 tiene cuatro partes de 听力 y cuatro de 阅读: cualquier L/R/W con su número.
alter table public.exam_attempt drop constraint if exists exam_attempt_check;
alter table public.exam_attempt drop constraint if exists exam_attempt_part_code_check;
alter table public.exam_attempt add constraint exam_attempt_part_code_check check (
  (scope = 'full' and part_code is null)
  or (scope = 'part' and part_code ~ '^[LRW][1-9]$')
  or (scope = 'section' and part_code in ('listening', 'reading', 'writing'))
);

-- 造句: contiene la palabra, al menos 3 caracteres chinos más que ella, acaba en 。！？
-- y solo lleva caracteres chinos, cifras y puntuación china. Sin espacios a los lados.
create or replace function public.exam_sentence_ok(p_sentence text, p_word text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(
    btrim(p_sentence) ~ '^[㐀-䶿一-鿿豈-﫿0-9，。！？、：；“”‘’（）《》…—]*$'
    and strpos(btrim(p_sentence), p_word) > 0
    and char_length(regexp_replace(btrim(p_sentence), '[^㐀-䶿一-鿿豈-﫿]', '', 'g'))
        >= char_length(regexp_replace(p_word, '[^㐀-䶿一-鿿豈-﫿]', '', 'g')) + 3
    and btrim(p_sentence) ~ '[。！？]$',
    false
  );
$$;

create or replace function public.get_exam_form(p_level int, p_form text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_form public.exam_form;
begin
  if v_user is null then
    raise exception 'get_exam_form requiere usuario' using errcode = '42501';
  end if;

  if p_form is not null then
    select * into v_form from public.exam_form where level = p_level and code = p_form;
  else
    select f.* into v_form
      from public.exam_form f
      left join lateral (
        select max(a.finished_at) as last_full
          from public.exam_attempt a
         where a.user_id = v_user and a.level = f.level and a.form_code = f.code and a.scope = 'full'
      ) done on true
     where f.level = p_level
     order by done.last_full is not null, done.last_full, f.code
     limit 1;
  end if;

  if v_form.code is null then
    return null;
  end if;

  return jsonb_build_object(
    'level', v_form.level,
    'code', v_form.code,
    'content', public.exam_strip_answers(v_form.content),
    'timeline', v_form.timeline,
    'media', v_form.media,
    'structure', (
      select jsonb_build_object(
        'total_minutes', s.total_minutes,
        'answer_sheet_minutes', s.answer_sheet_minutes,
        'sections', (
          select coalesce(jsonb_agg(jsonb_build_object(
                   'code', section ->> 'code',
                   'title', section ->> 'title',
                   'minutes', (section ->> 'minutes')::int
                 ) order by position), '[]'::jsonb)
            from jsonb_array_elements(s.sections) with ordinality as entry(section, position)
        )
      )
        from public.exam_structure s
       where s.hsk_level = v_form.level
    ),
    'repeated', exists (
      select 1 from public.exam_attempt a
       where a.user_id = v_user and a.level = v_form.level and a.form_code = v_form.code and a.scope = 'full'
    )
  );
end;
$$;

-- Corrige un intento con las respuestas de exam_form y lo guarda.
-- p_attempt: { level, form_code, scope, part_code?, started_at,
--              answers: { "<slug del grupo>": [respuesta de la pregunta 0, 1…] } }
-- Cada respuesta es el índice de la opción, el carácter escrito (handwrite) o la frase
-- (sentence); null si no se respondió. Toda pregunta del alcance cuenta en el total.
-- Devuelve la fila y, para 造句, la frase de referencia de cada pregunta del alcance
-- (`sentence_review`): tras entregar ya no hay nada que ocultar.
create or replace function public.submit_exam_attempt(p_attempt jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_level int := (p_attempt ->> 'level')::int;
  v_code text := p_attempt ->> 'form_code';
  v_scope text := p_attempt ->> 'scope';
  v_part_code text := nullif(p_attempt ->> 'part_code', '');
  v_answers jsonb := coalesce(p_attempt -> 'answers', '{}'::jsonb);
  v_content jsonb;
  v_group jsonb;
  v_item jsonb;
  v_index int;
  v_part text;
  v_kind text;
  v_section text;
  v_given jsonb;
  v_right boolean;
  v_parts jsonb := '{}'::jsonb;
  v_sections jsonb := '{}'::jsonb;
  v_review jsonb := '[]'::jsonb;
  v_correct int := 0;
  v_total int := 0;
  v_repeated boolean := false;
  v_row public.exam_attempt;
begin
  if v_user is null then
    raise exception 'submit_exam_attempt requiere usuario' using errcode = '42501';
  end if;

  select content into v_content from public.exam_form where level = v_level and code = v_code;
  if v_content is null then
    raise exception 'No existe la forma % del nivel %', v_code, v_level using errcode = '22023';
  end if;

  for v_group in select value from jsonb_array_elements(v_content -> 'groups') loop
    v_part := v_group ->> 'part';
    v_kind := v_group ->> 'kind';
    if v_kind is null then
      raise exception 'El grupo % de la forma % no tiene kind', v_group ->> 'slug', v_code using errcode = '22023';
    end if;
    v_section := case left(v_part, 1) when 'L' then 'listening' when 'R' then 'reading' else 'writing' end;
    continue when v_scope = 'part' and v_part <> v_part_code;
    continue when v_scope = 'section' and v_section <> v_part_code;

    v_index := 0;
    for v_item in select value from jsonb_array_elements(v_group -> 'items') loop
      v_given := v_answers -> (v_group ->> 'slug') -> v_index;
      v_right := v_given is not null and jsonb_typeof(v_given) <> 'null' and (
        case v_kind
          when 'handwrite' then v_given #>> '{}' = v_item ->> 'answer'
          when 'sentence' then jsonb_typeof(v_given) = 'string'
            and public.exam_sentence_ok(v_given #>> '{}', v_item #>> '{word,zh}')
          else jsonb_typeof(v_given) = 'number' and (v_given #>> '{}')::numeric = (v_item ->> 'answer')::numeric
        end
      );

      if v_kind = 'sentence' then
        v_review := v_review || jsonb_build_array(jsonb_build_object(
          'slug', v_group ->> 'slug',
          'index', v_index,
          'word', v_item #>> '{word,zh}',
          'given', v_given,
          'correct', v_right,
          'reference', v_item ->> 'answer'
        ));
      end if;

      v_parts := jsonb_set(v_parts, array[v_part], jsonb_build_object(
        'correct', coalesce((v_parts -> v_part ->> 'correct')::int, 0) + (case when v_right then 1 else 0 end),
        'total', coalesce((v_parts -> v_part ->> 'total')::int, 0) + 1
      ));
      v_sections := jsonb_set(v_sections, array[v_section], jsonb_build_object(
        'correct', coalesce((v_sections -> v_section ->> 'correct')::int, 0) + (case when v_right then 1 else 0 end),
        'total', coalesce((v_sections -> v_section ->> 'total')::int, 0) + 1
      ));
      v_correct := v_correct + (case when v_right then 1 else 0 end);
      v_total := v_total + 1;
      v_index := v_index + 1;
    end loop;
  end loop;

  if v_total = 0 then
    raise exception 'El intento no cubre ninguna pregunta (% %)', v_scope, v_part_code using errcode = '22023';
  end if;

  select coalesce(jsonb_object_agg(key, value || jsonb_build_object(
           'percent', round(100.0 * (value ->> 'correct')::int / (value ->> 'total')::int)::int)), '{}'::jsonb)
    into v_parts from jsonb_each(v_parts);
  select coalesce(jsonb_object_agg(key, value || jsonb_build_object(
           'percent', round(100.0 * (value ->> 'correct')::int / (value ->> 'total')::int)::int)), '{}'::jsonb)
    into v_sections from jsonb_each(v_sections);

  if v_scope = 'full' then
    v_repeated := exists (
      select 1 from public.exam_attempt a
       where a.user_id = v_user and a.level = v_level and a.form_code = v_code and a.scope = 'full'
    );
  end if;

  insert into public.exam_attempt (
    user_id, level, form_code, scope, part_code, started_at, answers,
    section_scores, part_scores, total_percent, repeated
  ) values (
    v_user, v_level, v_code, v_scope, v_part_code,
    coalesce((p_attempt ->> 'started_at')::timestamptz, now()), v_answers,
    v_sections, v_parts, round(100.0 * v_correct / v_total)::int, v_repeated
  )
  returning * into v_row;

  return to_jsonb(v_row) || jsonb_build_object('sentence_review', v_review);
end;
$$;

revoke all on function public.exam_sentence_ok(text, text) from public;
revoke all on function public.get_exam_form(int, text) from public;
revoke all on function public.submit_exam_attempt(jsonb) from public;
grant execute on function public.exam_sentence_ok(text, text) to authenticated, service_role;
grant execute on function public.get_exam_form(int, text) to authenticated;
grant execute on function public.submit_exam_attempt(jsonb) to authenticated;
