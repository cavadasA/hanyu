-- Plan 15: cuánto del nivel está asentado, para que Hoy ofrezca el simulacro
-- como prueba de nivel cuando el nivel actual está casi completo.
--
-- No se puede sacar de study_units(): esa función sólo devuelve las unidades
-- incompletas que no están bloqueadas por un prerrequisito de gramática, así que
-- una unidad bloqueada parecería asentada. Aquí se cuentan todas las unidades
-- del nivel que tienen algo que aprender, con el mismo criterio de «asentada»
-- que study_units() y active_unit(): todas sus palabras, y su gramática si la
-- hay, con la estabilidad de unit_completion_stability_days() o suspendidas.

create or replace function public.level_unit_progress(
  p_level integer,
  p_stability_days numeric default public.unit_completion_stability_days()
)
returns table(total_units integer, settled_units integer)
language sql
security definer
set search_path = public
as $$
  with progress as (
    select
      u.code,
      (
        count(uw.word_id)::integer + case when cardinality(u.patterns) > 0 then 1 else 0 end
      )::integer as total_items,
      (
        count(*) filter (
          where uw.word_id is not null
            and (coalesce(s.stability, 0) >= p_stability_days or coalesce(s.suspended, false))
        )::integer
        + case when cardinality(u.patterns) > 0 and exists (
            select 1
            from public.learner_skill_state gs
            where gs.user_id = auth.uid()
              and gs.target_kind = 'grammar'
              and gs.target_id = gp.id
              and gs.skill = 'recognition'
              and (coalesce(gs.stability, 0) >= p_stability_days or coalesce(gs.suspended, false))
          ) then 1 else 0 end
      )::integer as settled_items
    from public.unit u
    left join public.unit_word uw on uw.hsk_level = u.hsk_level and uw.code = u.code
    left join public.grammar_points gp on gp.hsk_level = u.hsk_level and gp.code = u.code
    left join public.learner_skill_state s
      on s.user_id = auth.uid()
     and s.target_kind = 'word'
     and s.target_id = uw.word_id
     and s.skill = 'recognition'
    where u.hsk_level = p_level
    group by u.hsk_level, u.code, gp.id, u.patterns
  )
  select
    count(*) filter (where total_items > 0)::integer as total_units,
    count(*) filter (where total_items > 0 and settled_items >= total_items)::integer as settled_units
  from progress;
$$;

revoke all on function public.level_unit_progress(integer, numeric) from public;
grant execute on function public.level_unit_progress(integer, numeric) to authenticated;
