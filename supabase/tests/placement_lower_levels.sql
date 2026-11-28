-- Prueba integral multinivel (28-nov-2026): quien el diagnóstico ubica en HSK 2
-- o 3 no tenía por sabido el vocabulario de los niveles de abajo («conoces el
-- 7 %» en una lectura de HSK 2, examen de HSK 3 «preparado al 2 %»).
--
-- Cubre: mark_lower_levels_known(n) da por sabidas (suspendidas) las palabras
-- de HSK < n sin estado, no toca las que ya tienen estado ni las del nivel n.
--
-- Ejecutar sobre una base Supabase ya migrada:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/placement_lower_levels.sql

begin;

insert into auth.users (id, aud, role, email, created_at, updated_at)
values ('f0000000-0000-0000-0000-000000002803', 'authenticated', 'authenticated', 'placement-lower@example.com', now(), now());

-- Una palabra de HSK 1 ya en estudio: no se suspende.
insert into public.learner_skill_state (user_id, target_kind, target_id, skill, fsrs_state, stability, suspended)
select 'f0000000-0000-0000-0000-000000002803', 'word', w.id, 'recognition', 'review', 3, false
from (select id from public.words where hsk_level = 1 order by id limit 1) w;

select set_config('request.jwt.claims', '{"sub":"f0000000-0000-0000-0000-000000002803","role":"authenticated"}', true);

do $$
declare
  v_marked integer;
  v_lower integer;
  v_suspended integer;
  v_level3 integer;
  v_studying integer;
begin
  select count(*) into v_lower from public.words where hsk_level < 3;

  select public.mark_lower_levels_known(3) into v_marked;
  if v_marked <> v_lower - 1 then
    raise exception 'mark_lower_levels_known(3) marcó %; esperaba % (todas las de HSK 1 y 2 menos la que ya estaba en estudio)', v_marked, v_lower - 1;
  end if;

  select count(*) into v_suspended
  from public.learner_skill_state s join public.words w on w.id = s.target_id
  where s.user_id = 'f0000000-0000-0000-0000-000000002803' and s.target_kind = 'word'
    and s.skill = 'recognition' and s.suspended and w.hsk_level < 3;
  if v_suspended <> v_lower - 1 then
    raise exception 'hay % palabras de HSK 1-2 dadas por sabidas; esperaba %', v_suspended, v_lower - 1;
  end if;

  select count(*) into v_level3
  from public.learner_skill_state s join public.words w on w.id = s.target_id
  where s.user_id = 'f0000000-0000-0000-0000-000000002803' and w.hsk_level >= 3;
  if v_level3 <> 0 then
    raise exception 'mark_lower_levels_known(3) tocó % palabras de HSK 3', v_level3;
  end if;

  select count(*) into v_studying
  from public.learner_skill_state
  where user_id = 'f0000000-0000-0000-0000-000000002803' and not suspended and fsrs_state = 'review';
  if v_studying <> 1 then
    raise exception 'la palabra que ya estaba en estudio se suspendió';
  end if;

  select public.mark_lower_levels_known(1) into v_marked;
  if v_marked <> 0 then
    raise exception 'mark_lower_levels_known(1) marcó %; en HSK 1 no hay nivel inferior', v_marked;
  end if;
end $$;

rollback;
