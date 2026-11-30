-- Práctica libre (30-nov-2026): con todo repasado, Repasos sólo decía «vuelve
-- mañana». build_review_queue_mode('practice') da tarjetas ya estudiadas,
-- aunque no toque repasarlas, con las más flojas primero.
--
-- Cubre: no entran las nuevas ni las suspendidas; entran aunque su repaso sea
-- en el futuro; respeta el límite; las de más fallos entran antes que las
-- sólidas cuando no caben todas; no cambia nada del calendario.
--
-- Ejecutar sobre una base Supabase ya migrada:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/practice_mode.sql

begin;

insert into auth.users (id, aud, role, email, created_at, updated_at)
values ('f0000000-0000-0000-0000-000000003001', 'authenticated', 'authenticated', 'practice-mode@example.com', now(), now());

set local "request.jwt.claim.sub" = 'f0000000-0000-0000-0000-000000003001';
select public.add_level_deck(1);

-- 40 palabras estudiadas con el próximo repaso dentro de 10 días: 5 flojas
-- (3 fallos) y 35 sólidas. Una más, floja pero suspendida. El resto, nuevas.
with studied as (
  select s.id, row_number() over (order by s.target_id) as n
  from public.learner_skill_state s
  where s.user_id = 'f0000000-0000-0000-0000-000000003001'
    and s.target_kind = 'word' and s.skill = 'recognition'
  order by s.target_id
  limit 41
)
update public.learner_skill_state s
set fsrs_state = 'review',
    reps = 4,
    lapses = case when studied.n <= 6 then 3 else 0 end,
    stability = case when studied.n <= 6 then 1.5 else 40 end,
    difficulty = 5,
    last_reviewed_at = now() - interval '1 day',
    next_review_at = now() + interval '10 days',
    suspended = studied.n = 6
from studied
where s.id = studied.id;

create temp table before_state as
select id, version, next_review_at, stability, lapses
from public.learner_skill_state
where user_id = 'f0000000-0000-0000-0000-000000003001';

do $$
declare
  v_count integer;
  v_bad integer;
begin
  select count(*) into v_count from public.build_review_queue_mode('review', null, 'recognition', null);
  if v_count <> 0 then
    raise exception 'con todo al día, Repasar debía estar vacío, dio %', v_count;
  end if;

  select count(*) into v_count from public.build_review_queue_mode('practice', null, 'recognition', null);
  if v_count <> 20 then
    raise exception 'sin límite, la práctica debía dar 20, dio %', v_count;
  end if;

  select count(*) into v_count from public.build_review_queue_mode('practice', null, 'recognition', 8);
  if v_count <> 8 then
    raise exception 'con límite 8, la práctica debía dar 8, dio %', v_count;
  end if;

  select count(*) into v_bad
  from public.build_review_queue_mode('practice', null, 'recognition', 100) q
  where q.fsrs_state = 'new';
  if v_bad <> 0 then
    raise exception 'la práctica no debía traer palabras nuevas, trajo %', v_bad;
  end if;

  select count(*) into v_count from public.build_review_queue_mode('practice', null, 'recognition', 100);
  if v_count <> 40 then
    raise exception 'con límite amplio debían entrar las 40 estudiadas sin la suspendida, dio %', v_count;
  end if;

  -- Con límite 1 el grupo sorteado es de 3 tarjetas: las 5 flojas copan el
  -- grupo, así que siempre sale una floja.
  for i in 1..10 loop
    select count(*) into v_bad
    from public.build_review_queue_mode('practice', null, 'recognition', 1) q
    where q.lapses = 0;
    if v_bad <> 0 then
      raise exception 'la práctica debía empezar por las palabras que más fallas';
    end if;
  end loop;

  select count(*) into v_bad
  from public.learner_skill_state s
  join before_state b on b.id = s.id
  where s.version <> b.version
     or s.next_review_at is distinct from b.next_review_at
     or s.stability is distinct from b.stability
     or s.lapses <> b.lapses;
  if v_bad <> 0 then
    raise exception 'pedir la cola de práctica no debía tocar el calendario (% filas cambiaron)', v_bad;
  end if;
end $$;

rollback;
