-- Práctica libre (30-nov-2026): con todo repasado, Repasos sólo decía «vuelve
-- mañana». El modo 'practice' da tarjetas ya estudiadas, las más flojas
-- primero, y la app las califica sin tocar FSRS (como el examen, pero con
-- pistas y sin cronómetro). Misma firma: sólo se añade la rama.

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

  if p_mode not in ('learn', 'review', 'exam', 'practice') then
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

  -- Práctica libre: lo ya estudiado, sin tocar el calendario. Entra primero
  -- lo más flojo (más fallos, menos estabilidad), y se sortea dentro de ese
  -- grupo para que «Practicar otra vez» no repita siempre las mismas.
  if p_mode = 'practice' then
    return query
    with scope as (
      select distinct dc.word_id
      from public.deck_cards dc
      join public.decks d on d.id = dc.deck_id
      where d.user_id = v_user_id
        and ((p_deck_id is null and d.is_active) or d.id = p_deck_id)
    ),
    weakest as (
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
      order by s.lapses desc, s.stability asc nulls first
      limit greatest(1, coalesce(p_limit, 20)) * 3
    )
    select w.*
    from weakest w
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
    -- Con ritmo de examen y sin límite explícito, la sesión da lo que pide el
    -- ritmo aunque pase del tamaño de sesión: Hoy promete ese número.
    if p_new_per_day is not null and p_limit is null then
      v_session := greatest(v_session, least(greatest(p_new_per_day, 0), 100));
    end if;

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

