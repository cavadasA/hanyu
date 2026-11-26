-- Plan 16: el camino por niveles.
--
-- - level_up_pending: la app avisa de la subida de nivel hasta que el usuario
--   la da por vista.
-- - level_mastery(): los recuentos por nivel con los que el dominio decide la
--   subida (packages/domain/src/planner/level.ts). El umbral vive allí, no aquí.
-- - add_level_deck(): el mazo de un nivel, idempotente.
-- - promote_level(): la subida, atómica: sólo si el nivel sigue siendo el de
--   partida y el siguiente tiene palabras, y con el mazo del nivel nuevo.
-- - study_units(): el camino empieza en el nivel actual y llega hasta el mayor
--   nivel con mazo de nivel activo. Quien elige HSK 3 empieza en 3.x; quien
--   adelanta el mazo de HSK 2 sigue de 1.x a 2.x; quien sube a HSK 2 deja atrás
--   las unidades de HSK 1 (lo introducido sigue en repaso).
-- - build_review_queue_mode(): acepta el ritmo de examen (p_new_per_day) sin
--   tocar el ajuste del usuario.
-- - Usuarios de antes (el onboarding viejo creaba HSK 1 + 2 con nivel 2): su
--   nivel baja al menor de su mazo de estudio; si ya cumplen el umbral, la
--   primera carga de Hoy los vuelve a subir.

alter table public.user_settings
  add column if not exists level_up_pending boolean not null default false;

-- Niveles de los mazos de estudio activos: el mazo del plan (is_default) y los
-- de plantilla por nivel. Los temáticos o propios no marcan el camino.
create or replace function public.study_deck_levels()
returns table(hsk_level integer)
language sql
stable
security definer
set search_path = public
as $$
  select distinct w.hsk_level
  from public.decks d
  left join public.deck_templates t on t.id = d.source_template_id
  join public.deck_cards dc on dc.deck_id = d.id
  join public.words w on w.id = dc.word_id
  where d.user_id = auth.uid()
    and d.is_active
    and (d.is_default or t.hsk_level is not null)
    and w.hsk_level is not null;
$$;

revoke all on function public.study_deck_levels() from public;
grant execute on function public.study_deck_levels() to authenticated;

create or replace function public.study_ceiling_level()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select greatest(
    us.current_level,
    coalesce((select max(l.hsk_level) from public.study_deck_levels() l), 0)
  )
  from public.user_settings us
  where us.user_id = auth.uid();
$$;

revoke all on function public.study_ceiling_level() from public;
grant execute on function public.study_ceiling_level() to authenticated;

create or replace function public.level_mastery(
  p_levels integer[],
  p_stability_days numeric default public.unit_completion_stability_days()
)
returns table(
  level integer,
  total_words integer,
  settled_words integer,
  introduced_words integer,
  total_grammar integer,
  seen_grammar integer
)
language sql
stable
security definer
set search_path = public
as $$
  with levels as (
    select distinct unnest(p_levels) as level
  ),
  words_by_level as (
    select
      w.hsk_level as level,
      count(*)::integer as total,
      count(*) filter (
        where coalesce(s.stability, 0) >= p_stability_days or coalesce(s.suspended, false)
      )::integer as settled,
      count(*) filter (
        where coalesce(s.fsrs_state, 'new') <> 'new' or coalesce(s.suspended, false)
      )::integer as introduced
    from public.words w
    left join public.learner_skill_state s
      on s.user_id = auth.uid()
     and s.target_kind = 'word'
     and s.target_id = w.id
     and s.skill = 'recognition'
    where w.hsk_level = any(p_levels)
    group by w.hsk_level
  ),
  grammar_by_level as (
    select
      gp.hsk_level as level,
      count(*)::integer as total,
      count(*) filter (
        where s.fsrs_state = 'review' or coalesce(s.suspended, false)
      )::integer as seen
    from public.grammar_points gp
    left join public.learner_skill_state s
      on s.user_id = auth.uid()
     and s.target_kind = 'grammar'
     and s.target_id = gp.id
     and s.skill = 'recognition'
    where gp.hsk_level = any(p_levels)
    group by gp.hsk_level
  )
  select
    l.level,
    coalesce(w.total, 0),
    coalesce(w.settled, 0),
    coalesce(w.introduced, 0),
    coalesce(g.total, 0),
    coalesce(g.seen, 0)
  from levels l
  left join words_by_level w on w.level = l.level
  left join grammar_by_level g on g.level = l.level
  order by l.level;
$$;

revoke all on function public.level_mastery(integer[], numeric) from public;
grant execute on function public.level_mastery(integer[], numeric) to authenticated;

create or replace function public.add_level_deck(p_level integer)
returns table(deck_id uuid, created boolean)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_user_id uuid := auth.uid();
  v_deck_id uuid;
  v_template_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  -- Dos llamadas a la vez (la subida y el botón de Progreso) no crean dos mazos.
  perform pg_advisory_xact_lock(hashtext('add_level_deck:' || v_user_id::text));

  -- Ya hay un mazo de estudio activo con palabras de ese nivel.
  select d.id into v_deck_id
  from public.decks d
  left join public.deck_templates t on t.id = d.source_template_id
  join public.deck_cards dc on dc.deck_id = d.id
  join public.words w on w.id = dc.word_id
  where d.user_id = v_user_id
    and d.is_active
    and (d.is_default or t.hsk_level is not null)
    and w.hsk_level = p_level
  limit 1;

  if v_deck_id is not null then
    deck_id := v_deck_id;
    created := false;
    return next;
    return;
  end if;

  -- Un mazo de ese nivel desactivado se vuelve a activar en vez de duplicarlo.
  select d.id into v_deck_id
  from public.decks d
  join public.deck_templates t on t.id = d.source_template_id
  where d.user_id = v_user_id and t.hsk_level = p_level and not d.is_active
  order by d.created_at
  limit 1;

  if v_deck_id is not null then
    update public.decks set is_active = true, updated_at = now() where id = v_deck_id;
    deck_id := v_deck_id;
    created := false;
    return next;
    return;
  end if;

  if not exists (select 1 from public.words w where w.hsk_level = p_level) then
    deck_id := null;
    created := false;
    return next;
    return;
  end if;

  select t.id into v_template_id
  from public.deck_templates t
  where t.hsk_level = p_level
  order by t.sort_order
  limit 1;

  if v_template_id is not null then
    select a.deck_id into v_deck_id from public.add_deck_from_template(v_template_id) a;
  else
    insert into public.decks (user_id, name, description)
    values (v_user_id, 'HSK ' || p_level, 'Vocabulario de HSK ' || p_level || '.')
    returning id into v_deck_id;

    insert into public.deck_cards (deck_id, word_id)
    select v_deck_id, w.id from public.words w where w.hsk_level = p_level
    on conflict do nothing;

    insert into public.srs_cards (user_id, word_id)
    select v_user_id, w.id from public.words w where w.hsk_level = p_level
    on conflict do nothing;
  end if;

  deck_id := v_deck_id;
  created := true;
  return next;
end;
$$;

revoke all on function public.add_level_deck(integer) from public;
grant execute on function public.add_level_deck(integer) to authenticated;

create or replace function public.promote_level(p_from integer)
returns table(promoted boolean, current_level integer, deck_id uuid)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_user_id uuid := auth.uid();
  v_level integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if exists (select 1 from public.words w where w.hsk_level = p_from + 1) then
    update public.user_settings us
    set current_level = p_from + 1, level_up_pending = true, updated_at = now()
    where us.user_id = v_user_id and us.current_level = p_from
    returning us.current_level into v_level;
  end if;

  if v_level is null then
    promoted := false;
    select us.current_level into current_level from public.user_settings us where us.user_id = v_user_id;
    deck_id := null;
    return next;
    return;
  end if;

  promoted := true;
  current_level := v_level;
  select a.deck_id into deck_id from public.add_level_deck(v_level) a;
  return next;
end;
$$;

revoke all on function public.promote_level(integer) from public;
grant execute on function public.promote_level(integer) to authenticated;

-- El camino: del nivel actual al techo de los mazos de estudio.
create or replace function public.study_units(
  p_stability_days numeric default public.unit_completion_stability_days()
)
returns table(
  hsk_level integer,
  code text,
  title text,
  total_words integer,
  settled_words integer,
  word_count integer,
  pattern_count integer,
  grammar_id bigint,
  total_items integer,
  settled_items integer,
  order_idx integer
)
language sql
security definer
set search_path = public
as $$
  with bounds as (
    select us.current_level as low, public.study_ceiling_level() as high
    from public.user_settings us
    where us.user_id = auth.uid()
  ),
  progress as (
    select
      u.hsk_level,
      u.code,
      u.title,
      u.order_idx,
      gp.id as grammar_id,
      count(uw.word_id)::integer as total_words,
      count(uw.word_id)::integer as word_count,
      count(*) filter (
        where uw.word_id is not null
          and (coalesce(s.stability, 0) >= p_stability_days or coalesce(s.suspended, false))
      )::integer as settled_words,
      cardinality(u.patterns)::integer as pattern_count,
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
    cross join bounds b
    left join public.unit_word uw on uw.hsk_level = u.hsk_level and uw.code = u.code
    left join public.grammar_points gp on gp.hsk_level = u.hsk_level and gp.code = u.code
    left join public.learner_skill_state s
      on s.user_id = auth.uid()
     and s.target_kind = 'word'
     and s.target_id = uw.word_id
     and s.skill = 'recognition'
    where u.hsk_level between b.low and b.high
    group by u.hsk_level, u.code, u.title, u.order_idx, gp.id, u.patterns
  ),
  incomplete as (
    select * from progress
    where total_items > 0 and settled_items < total_items
  )
  select i.hsk_level, i.code, i.title, i.total_words, i.settled_words,
    i.word_count, i.pattern_count, i.grammar_id, i.total_items, i.settled_items,
    i.order_idx
  from incomplete i
  where not exists (
    select 1
    from public.grammar_prerequisite gp
    join incomplete req
      on req.hsk_level = gp.requires_level and req.code = gp.requires_code
    where gp.hsk_level = i.hsk_level and gp.code = i.code
  )
  order by case when i.total_words > 0 then 0 else 1 end,
    i.hsk_level, i.order_idx;
$$;

revoke all on function public.study_units(numeric) from public;
grant execute on function public.study_units(numeric) to authenticated;

-- La cola por modos, con el ritmo de examen. Se borra la versión de cuatro
-- argumentos para que PostgREST no tenga que elegir entre dos.
drop function if exists public.build_review_queue_mode(text, uuid, public.learning_skill, integer);

create or replace function public.build_review_queue_mode(
  p_mode text,
  p_deck_id uuid default null,
  p_skill public.learning_skill default 'recognition',
  p_limit integer default null,
  p_new_per_day integer default null
)
returns table(
  card_id uuid,
  user_id uuid,
  word_id bigint,
  skill public.learning_skill,
  is_new boolean,
  difficulty numeric,
  stability numeric,
  reps integer,
  lapses integer,
  learning_steps integer,
  scheduled_days integer,
  elapsed_days integer,
  fsrs_state text,
  next_review_at timestamptz,
  last_reviewed_at timestamptz,
  version bigint
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_user_id uuid := auth.uid();
  v_settings public.user_settings;
  v_today date := (now() at time zone 'utc')::date;
  v_introduced integer;
  v_new_allowance integer;
  v_session integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_mode not in ('learn', 'review', 'exam') then
    raise exception 'Unknown study mode: %', p_mode;
  end if;

  if p_mode = 'exam' then
    return query
    with scope as (
      select distinct dc.word_id
      from public.deck_cards dc
      join public.decks d on d.id = dc.deck_id
      where d.user_id = v_user_id
        and ((p_deck_id is null and d.is_active) or d.id = p_deck_id)
    )
    select
      sc.id as card_id, sc.user_id, s.target_id as word_id, s.skill, false as is_new,
      s.difficulty, s.stability, s.reps, s.lapses, s.learning_steps,
      s.scheduled_days, s.elapsed_days, s.fsrs_state,
      s.next_review_at, s.last_reviewed_at, s.version
    from public.learner_skill_state s
    join public.srs_cards sc on sc.user_id = s.user_id and sc.word_id = s.target_id
    where s.user_id = v_user_id
      and s.target_kind = 'word'
      and s.skill = p_skill
      and not s.suspended
      and s.fsrs_state <> 'new'
      and s.target_id in (select scope.word_id from scope)
    order by random()
    limit greatest(1, coalesce(p_limit, 20));
    return;
  end if;

  if p_mode = 'learn' then
    select * into v_settings
    from public.user_settings us
    where us.user_id = v_user_id;

    if not found then
      raise exception 'Settings not found';
    end if;

    v_session := least(
      greatest(1, coalesce(p_limit, v_settings.session_size)),
      v_settings.session_size
    );

    select coalesce(ust.cards_new, 0)
    into v_introduced
    from public.user_stats ust
    where ust.user_id = v_user_id and ust.date = v_today;

    -- El ritmo de examen sustituye al ajuste sólo hoy y sólo en esta cola;
    -- lo decide el dominio (examPace) y aquí sólo se acota. Ojo: greatest()
    -- ignora los null, así que el null se trata aparte.
    v_new_allowance := greatest(
      0,
      (case
        when p_new_per_day is null then v_settings.new_cards_per_day
        else least(greatest(p_new_per_day, 0), 100)
      end) - coalesce(v_introduced, 0)
    );

    return query
    with frontier as (
      select
        su.hsk_level,
        su.code,
        row_number() over (
          order by case when su.total_words > 0 then 0 else 1 end,
            su.hsk_level, su.order_idx
        ) as unit_rank
      from public.study_units() su
    ),
    scope as (
      select uw.word_id, min(f.unit_rank) as unit_rank
      from public.unit_word uw
      join frontier f on f.hsk_level = uw.hsk_level and f.code = uw.code
      join public.deck_cards dc on dc.word_id = uw.word_id
      join public.decks d on d.id = dc.deck_id
      where d.user_id = v_user_id
        and ((p_deck_id is null and d.is_active) or d.id = p_deck_id)
      group by uw.word_id
    )
    select
      sc.id as card_id, sc.user_id, w.id as word_id, p_skill as skill, true as is_new,
      s.difficulty, s.stability, s.reps, s.lapses, s.learning_steps,
      s.scheduled_days, s.elapsed_days, coalesce(s.fsrs_state, 'new') as fsrs_state,
      s.next_review_at, s.last_reviewed_at, coalesce(s.version, 0) as version
    from public.words w
    join scope on scope.word_id = w.id
    join public.srs_cards sc on sc.user_id = v_user_id and sc.word_id = w.id
    left join public.learner_skill_state s
      on s.user_id = v_user_id and s.target_kind = 'word'
     and s.target_id = w.id and s.skill = p_skill
    where coalesce(s.fsrs_state, 'new') = 'new'
      and coalesce(s.suspended, false) = false
    order by
      scope.unit_rank,
      case when w.hsk_level = v_settings.current_level then 0 else 1 end,
      w.hsk_level,
      coalesce(w.frequency, 2147483647),
      w.id
    limit least(v_new_allowance, v_session);
    return;
  end if;

  return query
  select q.*
  from public.build_review_queue(p_deck_id, p_skill, p_limit) q
  where not q.is_new;
end;
$$;

revoke all on function public.build_review_queue_mode(text, uuid, public.learning_skill, integer, integer) from public;
grant execute on function public.build_review_queue_mode(text, uuid, public.learning_skill, integer, integer) to authenticated;

-- Usuarios de antes: el nivel baja al menor de su mazo de estudio.
update public.user_settings us
set current_level = sub.min_level, updated_at = now()
from (
  select d.user_id, min(w.hsk_level) as min_level
  from public.decks d
  join public.deck_cards dc on dc.deck_id = d.id
  join public.words w on w.id = dc.word_id
  where d.is_default and d.is_active and w.hsk_level is not null
  group by d.user_id
) sub
where sub.user_id = us.user_id
  and sub.min_level < us.current_level;
