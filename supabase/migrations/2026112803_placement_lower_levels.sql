-- Prueba integral multinivel (28-nov-2026): quien empieza en HSK 2 o 3 (por el
-- diagnóstico o porque elige su nivel) no tenía por sabido el vocabulario de
-- los niveles de abajo: una lectura de HSK 2 le decía «conoces el 7 %» y el
-- examen de HSK 3 salía «preparado al 2 %».
--
-- mark_lower_levels_known(n) da por sabidas las palabras de HSK < n que el
-- usuario aún no tiene en estudio: estado de reconocimiento suspendido, como
-- las que el diagnóstico reconoce, y sin tarjeta. Lo que ya tiene estado no se
-- toca. Devuelve cuántas marcó.
create or replace function public.mark_lower_levels_known(p_level integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_marked integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  insert into public.learner_skill_state (
    user_id, target_kind, target_id, skill, suspended, fsrs_state
  )
  select v_user_id, 'word', w.id, 'recognition', true, 'new'
  from public.words w
  where w.hsk_level < p_level
  on conflict (user_id, target_kind, target_id, skill) do nothing;

  get diagnostics v_marked = row_count;
  return v_marked;
end;
$$;

revoke all on function public.mark_lower_levels_known(integer) from public;
grant execute on function public.mark_lower_levels_known(integer) to authenticated;

-- Quien ya empezó en un nivel superior: lo mismo, una vez.
insert into public.learner_skill_state (
  user_id, target_kind, target_id, skill, suspended, fsrs_state
)
select s.user_id, 'word', w.id, 'recognition', true, 'new'
from public.user_settings s
join public.words w on w.hsk_level < s.current_level
where s.current_level > 1
  and s.onboarding_completed_at is not null
on conflict (user_id, target_kind, target_id, skill) do nothing;
