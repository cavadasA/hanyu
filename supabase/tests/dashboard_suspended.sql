-- Prueba integral multinivel (28-nov-2026): quien el diagnóstico ubica en HSK 3
-- tiene un mazo de 506 tarjetas y «Estado de las tarjetas» decía «nuevas 518».
-- get_dashboard() contaba como nuevas las palabras suspendidas por el
-- diagnóstico, algunas de HSK 1 y 2 y sin tarjeta.
--
-- Cubre: by_status de get_dashboard() no cuenta lo suspendido.
--
-- Ejecutar sobre una base Supabase ya migrada:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/dashboard_suspended.sql

begin;

insert into auth.users (id, aud, role, email, created_at, updated_at)
values ('f0000000-0000-0000-0000-000000002802', 'authenticated', 'authenticated', 'dashboard-suspended@example.com', now(), now());

-- Tres palabras con estado de reconocimiento: una nueva y dos suspendidas.
insert into public.learner_skill_state (user_id, target_kind, target_id, skill, fsrs_state, suspended)
select 'f0000000-0000-0000-0000-000000002802', 'word', w.id, 'recognition', 'new', w.rn > 1
from (select id, row_number() over (order by id) as rn from public.words order by id limit 3) w;

select set_config('request.jwt.claims', '{"sub":"f0000000-0000-0000-0000-000000002802","role":"authenticated"}', true);

do $$
declare
  v_new integer;
begin
  select coalesce((public.get_dashboard() -> 'cards' -> 'by_status' ->> 'new')::integer, 0) into v_new;
  if v_new <> 1 then
    raise exception 'get_dashboard cuenta % nuevas; las suspendidas no son tarjetas nuevas (esperaba 1)', v_new;
  end if;
end $$;

rollback;
