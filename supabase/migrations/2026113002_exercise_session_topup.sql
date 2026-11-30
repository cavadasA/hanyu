-- Flujo de ejercicios (30-nov-2026): Hoy pide 5 ejercicios, pero la sesión
-- sólo traía los de la unidad activa (unos 3) y volver a entrar repetía esos
-- mismos. La sesión pasa a llenarse siempre hasta p_length, por este orden:
--
--   0. los de la unidad activa;
--   1. los de palabras que se han fallado en los últimos 14 días;
--   2. los de unidades anteriores del mismo nivel (la más cercana primero);
--   3. los de niveles inferiores;
--   4. en último lugar, los de unidades posteriores del mismo nivel (la más
--      cercana primero): usan palabras que quizá no se han visto, pero quien
--      está en la primera unidad también tiene que poder hacer 5.
--
-- y dentro de cada grupo, primero lo que no se ha hecho hoy. Así «Otra ronda»
-- da ejercicios nuevos mientras los haya, y sólo repite cuando no queda nada.
-- El modo cuaderno de errores (p_target_word_ids) no cambia.
--
-- Cada ejercicio lleva `source` ('unit', 'mistake', 'level', 'review') para
-- que la app pueda decir de dónde sale. Misma firma que antes.

create or replace function public.build_exercise_session(
  p_unit_code text default null,
  p_length integer default 8,
  p_target_word_ids bigint[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_active_code text;
  v_active_level integer;
  v_unit_code text;
  v_unit_level integer;
  v_unit_order integer;
  v_unit_title text;
  v_length integer := least(20, greatest(1, coalesce(p_length, 8)));
  v_target_word_ids bigint[] := coalesce(array_remove(p_target_word_ids, null), '{}'::bigint[]);
  v_has_specific_exercises boolean := false;
  v_review_fallback boolean := false;
  v_today date := (now() at time zone 'utc')::date;
  v_exercises jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if cardinality(v_target_word_ids) > 0 then
    select max(ge.hsk_level)
      into v_unit_level
    from public.generated_exercises ge
    where ge.target_word_id = any(v_target_word_ids);

    if v_unit_level is null then
      raise exception 'No exercises available for the requested mistakes';
    end if;

    with candidates as (
      select distinct on (ge.prompt->>'slug')
        ge.id, ge.type, ge.hsk_level, ge.target_word_id, ge.prompt, ge.answer,
        'mistake'::text as source
      from public.generated_exercises ge
      where ge.target_word_id = any(v_target_word_ids)
        and nullif(ge.prompt->>'slug', '') is not null
      order by ge.prompt->>'slug', random()
    ), limited as (
      select * from candidates order by random() limit v_length
    )
    select coalesce(jsonb_agg(to_jsonb(limited)), '[]'::jsonb)
      into v_exercises
    from limited;

    return jsonb_build_object(
      'unit_code', null,
      'unit_title', 'Cuaderno de errores',
      'review_fallback', false,
      'hsk_level', v_unit_level,
      'length', jsonb_array_length(v_exercises),
      'exercises', v_exercises
    );
  end if;

  select au.code, au.hsk_level
    into v_active_code, v_active_level
  from public.active_unit() au
  limit 1;

  if nullif(trim(coalesce(p_unit_code, '')), '') is null then
    v_unit_code := v_active_code;
    v_unit_level := v_active_level;
  else
    select u.code, u.hsk_level
      into v_unit_code, v_unit_level
    from public.unit u
    where u.code = trim(p_unit_code)
      and (v_active_level is null or u.hsk_level <= v_active_level)
    order by (u.hsk_level = v_active_level) desc, u.hsk_level desc, u.order_idx
    limit 1;
  end if;

  if v_unit_code is null or v_unit_level is null then
    raise exception 'No active unit available';
  end if;

  select u.title, u.order_idx
    into v_unit_title, v_unit_order
  from public.unit u
  where u.code = v_unit_code
    and u.hsk_level = v_unit_level;

  select exists (
    select 1
    from public.generated_exercises ge
    where ge.hsk_level = v_unit_level
      and (
        ge.prompt->>'unit_code' = v_unit_code
        or exists (
          select 1
          from public.unit_word uw
          where uw.hsk_level = v_unit_level
            and uw.code = v_unit_code
            and uw.word_id = ge.target_word_id
        )
      )
  ) into v_has_specific_exercises;
  v_review_fallback := not v_has_specific_exercises;

  with done_today as (
    select distinct ge.prompt->>'slug' as slug
    from public.exercise_attempts ea
    join public.generated_exercises ge on ge.id = ea.exercise_id
    where ea.user_id = v_user_id
      and (ea.created_at at time zone 'utc')::date = v_today
  ),
  failed_words as (
    select distinct ge.target_word_id
    from public.exercise_attempts ea
    join public.generated_exercises ge on ge.id = ea.exercise_id
    where ea.user_id = v_user_id
      and not ea.is_correct
      and ea.created_at >= now() - interval '14 days'
      and ge.target_word_id is not null
  ),
  ranked as (
    select
      ge.id, ge.type, ge.hsk_level, ge.target_word_id, ge.prompt, ge.answer,
      case
        when ge.hsk_level = v_unit_level and (
          ge.prompt->>'unit_code' = v_unit_code
          or exists (
            select 1
            from public.unit_word uw
            where uw.hsk_level = v_unit_level
              and uw.code = v_unit_code
              and uw.word_id = ge.target_word_id
          )
        ) then 0
        when ge.target_word_id in (select fw.target_word_id from failed_words fw) then 1
        when ge.hsk_level = v_unit_level
          and u.order_idx is not null and v_unit_order is not null
          and u.order_idx > v_unit_order then 4
        when ge.hsk_level = v_unit_level then 2
        else 3
      end as tier,
      coalesce(u.order_idx, 0) as unit_order,
      (ge.prompt->>'slug') in (select dt.slug from done_today dt) as done
    from public.generated_exercises ge
    left join public.unit u
      on u.code = ge.prompt->>'unit_code' and u.hsk_level = ge.hsk_level
    where nullif(ge.prompt->>'slug', '') is not null
      and ge.hsk_level <= v_unit_level
  ),
  candidates as (
    select distinct on (r.prompt->>'slug') r.*
    from ranked r
    order by r.prompt->>'slug', r.tier, random()
  ),
  limited as (
    select
      c.id, c.type, c.hsk_level, c.target_word_id, c.prompt, c.answer,
      case c.tier when 0 then 'unit' when 1 then 'mistake' when 3 then 'review' else 'level' end as source
    from candidates c
    order by
      c.done,
      c.tier,
      -- En el mismo nivel, la unidad más cercana a la activa primero.
      case c.tier when 2 then -c.unit_order when 4 then c.unit_order else 0 end,
      random()
    limit v_length
  )
  select coalesce(jsonb_agg(to_jsonb(limited)), '[]'::jsonb)
    into v_exercises
  from limited;

  return jsonb_build_object(
    'unit_code', case when v_review_fallback then null else v_unit_code end,
    'unit_title', coalesce(v_unit_title, v_unit_code, 'Repaso HSK ' || v_unit_level),
    'review_fallback', v_review_fallback,
    'hsk_level', v_unit_level,
    'length', jsonb_array_length(v_exercises),
    'exercises', v_exercises
  );
end;
$$;
revoke all on function public.build_exercise_session(text, integer, bigint[]) from public;
grant execute on function public.build_exercise_session(text, integer, bigint[]) to authenticated;
