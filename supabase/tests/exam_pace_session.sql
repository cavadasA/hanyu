-- Prueba integral multinivel (28-nov-2026): Hoy decía «Ritmo de examen: 30 al
-- día» pero ofrecía «20 palabras nuevas»: la cola de Learn se cortaba en
-- session_size aunque el ritmo pidiera más.
--
-- Cubre: build_review_queue_mode('learn') sin límite explícito da tantas
-- nuevas como pide el ritmo, aunque pase de session_size; con límite
-- explícito, el límite manda.
--
-- Ejecutar sobre una base Supabase ya migrada:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/exam_pace_session.sql

begin;

insert into auth.users (id, aud, role, email, created_at, updated_at)
values ('f0000000-0000-0000-0000-000000002804', 'authenticated', 'authenticated', 'exam-pace-session@example.com', now(), now());

update public.user_settings
set current_level = 1, new_cards_per_day = 10, session_size = 20
where user_id = 'f0000000-0000-0000-0000-000000002804';

set local "request.jwt.claim.sub" = 'f0000000-0000-0000-0000-000000002804';
select public.add_level_deck(1);

do $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.build_review_queue_mode('learn', null, 'recognition', null);
  if v_count <> 10 then
    raise exception 'sin ritmo, Learn debía dar las 10 nuevas del ajuste, dio %', v_count;
  end if;

  select count(*) into v_count from public.build_review_queue_mode('learn', null, 'recognition', null, 30);
  if v_count <> 30 then
    raise exception 'con ritmo 30 y sesión de 20, Learn debía dar 30 nuevas, dio %', v_count;
  end if;

  select count(*) into v_count from public.build_review_queue_mode('learn', null, 'recognition', 15, 30);
  if v_count <> 15 then
    raise exception 'con límite explícito 15, Learn debía dar 15, dio %', v_count;
  end if;
end $$;

rollback;
