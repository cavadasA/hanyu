-- Flujo de ejercicios (30-nov-2026): la sesión de ejercicios se llena hasta el
-- tamaño pedido aunque la unidad activa tenga menos, empieza por la unidad
-- activa y no repite lo hecho hoy mientras haya otra cosa.
--
-- Ejecutar sobre una base Supabase ya migrada y sembrada:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/exercise_session_topup.sql

begin;

insert into auth.users (id, aud, role, email, created_at, updated_at)
values ('f0000000-0000-0000-0000-000000003002', 'authenticated', 'authenticated', 'exercise-topup@example.com', now(), now());

set local "request.jwt.claim.sub" = 'f0000000-0000-0000-0000-000000003002';
select public.add_level_deck(1);

create temp table s1 as
select e.value as ex, e.ordinality as pos
from jsonb_array_elements(public.build_exercise_session(null, 5)->'exercises') with ordinality e;

do $$
declare
  v_count integer;
  v_unit integer;
  v_first_not_unit integer;
  v_last_unit integer;
begin
  select count(*) into v_count from s1;
  if v_count <> 5 then
    raise exception 'la sesión debía traer 5 ejercicios, trajo %', v_count;
  end if;

  select count(*) into v_unit from s1 where ex->>'source' = 'unit';
  if v_unit = 0 then
    raise exception 'la sesión debía empezar por la unidad activa';
  end if;

  -- Los de la unidad van delante de los de relleno.
  select coalesce(min(pos), 99) into v_first_not_unit from s1 where ex->>'source' <> 'unit';
  select coalesce(max(pos), 0) into v_last_unit from s1 where ex->>'source' = 'unit';
  if v_last_unit > v_first_not_unit then
    raise exception 'los ejercicios de la unidad debían ir antes que el relleno';
  end if;
end $$;

-- Se hacen los cinco: la siguiente ronda no debe repetir ninguno si hay otros.
insert into public.exercise_attempts (user_id, exercise_id, submitted_answer, is_correct)
select auth.uid(), (ex->>'id')::uuid, '{}'::jsonb, true from s1;

do $$
declare
  v_repeated integer;
  v_count integer;
begin
  select count(*), count(*) filter (where (e.value->>'id') in (select ex->>'id' from s1))
    into v_count, v_repeated
  from jsonb_array_elements(public.build_exercise_session(null, 5)->'exercises') e;
  if v_count <> 5 then
    raise exception 'la segunda ronda debía traer 5, trajo %', v_count;
  end if;
  if v_repeated <> 0 then
    raise exception 'la segunda ronda repitió % ejercicios hechos hoy habiendo otros', v_repeated;
  end if;
end $$;

-- Un fallo reciente sube los ejercicios de esa palabra por delante del relleno.
insert into public.exercise_attempts (user_id, exercise_id, submitted_answer, is_correct, created_at)
select auth.uid(), ge.id, '{}'::jsonb, false, now() - interval '2 days'
from public.generated_exercises ge
where ge.hsk_level = 1
  and ge.prompt->>'slug' not in (select ex->'prompt'->>'slug' from s1)
  and ge.target_word_id is not null
order by ge.prompt->>'slug'
limit 1;

do $$
declare
  v_mistakes integer;
begin
  select count(*) into v_mistakes
  from jsonb_array_elements(public.build_exercise_session(null, 20)->'exercises') e
  where e.value->>'source' = 'mistake';
  if v_mistakes = 0 then
    raise exception 'los ejercicios de una palabra fallada debían entrar como mistake';
  end if;
end $$;

rollback;
