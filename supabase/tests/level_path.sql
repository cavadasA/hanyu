-- Plan 16: el camino por niveles.
--
-- Cubre:
--   1. level_mastery() cuenta palabras asentadas, introducidas y gramática vista;
--   2. quien está en HSK 3 con el mazo de HSK 3 empieza en una unidad de HSK 3;
--   3. quien está en HSK 1 con los mazos de HSK 1 y 2 sigue de 1.x a 2.x;
--   4. promote_level() dos veces sube un solo nivel y deja un solo mazo de HSK 2;
--   5. add_level_deck() antes de subir no duplica el mazo al subir;
--   6. build_review_queue_mode() acepta el ritmo de examen (p_new_per_day).
--
-- Usa el corpus sembrado (palabras, unidades, gramática y plantillas por nivel).
-- Ejecutar sobre una base Supabase ya migrada:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/level_path.sql

begin;

insert into auth.users (id, aud, role, email, created_at, updated_at)
values
  ('f0000000-0000-0000-0000-000000001601', 'authenticated', 'authenticated', 'level-path-1@example.com', now(), now()),
  ('f0000000-0000-0000-0000-000000001603', 'authenticated', 'authenticated', 'level-path-3@example.com', now(), now());

update public.user_settings
set current_level = 1, new_cards_per_day = 10, session_size = 40
where user_id = 'f0000000-0000-0000-0000-000000001601';

update public.user_settings
set current_level = 3
where user_id = 'f0000000-0000-0000-0000-000000001603';

-- 2. HSK 3 con su mazo: la unidad activa es de HSK 3.
set local "request.jwt.claim.sub" = 'f0000000-0000-0000-0000-000000001603';
select public.add_level_deck(3);

do $$
declare
  v_unit record;
begin
  select * into v_unit from public.active_unit();
  if v_unit.hsk_level is distinct from 3 then
    raise exception 'HSK 3: la unidad activa debía ser de HSK 3, es de HSK % (%)', v_unit.hsk_level, v_unit.code;
  end if;
end;
$$;

-- El resto, con el usuario de HSK 1.
set local "request.jwt.claim.sub" = 'f0000000-0000-0000-0000-000000001601';

do $$
declare
  v_mastery record;
  v_unit record;
  v_result record;
  v_decks integer;
  v_level integer;
  v_count integer;
  v_word bigint;
  v_grammar bigint;
begin
  -- 1. level_mastery: dos palabras de HSK 1, una asentada y otra introducida,
  --    otra suspendida por el diagnóstico, y un punto de gramática estudiado.
  select w.id into v_word from public.words w where w.hsk_level = 1 order by w.id limit 1;
  insert into public.learner_skill_state (user_id, target_kind, target_id, skill, fsrs_state, stability)
  values (auth.uid(), 'word', v_word, 'recognition', 'review', 30);

  select w.id into v_word from public.words w where w.hsk_level = 1 order by w.id offset 1 limit 1;
  insert into public.learner_skill_state (user_id, target_kind, target_id, skill, fsrs_state, stability)
  values (auth.uid(), 'word', v_word, 'recognition', 'learning', 1);

  select w.id into v_word from public.words w where w.hsk_level = 1 order by w.id offset 2 limit 1;
  insert into public.learner_skill_state (user_id, target_kind, target_id, skill, fsrs_state, suspended)
  values (auth.uid(), 'word', v_word, 'recognition', 'new', true);

  select gp.id into v_grammar from public.grammar_points gp where gp.hsk_level = 1 order by gp.id limit 1;
  perform public.mark_grammar_studied(v_grammar);

  select * into v_mastery from public.level_mastery(array[1]) where level = 1;
  if v_mastery.total_words <> (select count(*) from public.words where hsk_level = 1)
     or v_mastery.settled_words <> 2
     or v_mastery.introduced_words <> 3
     or v_mastery.total_grammar <> (select count(*) from public.grammar_points where hsk_level = 1)
     or v_mastery.seen_grammar <> 1 then
    raise exception 'level_mastery(1) inesperado: %', row_to_json(v_mastery);
  end if;

  select count(*) into v_count from public.level_mastery(array[1, 2, 3, 4]);
  if v_count <> 4 then
    raise exception 'level_mastery debe devolver una fila por nivel pedido, devolvió %', v_count;
  end if;
  select * into v_mastery from public.level_mastery(array[4]);
  if v_mastery.total_words <> 0 then
    raise exception 'HSK 4 no tiene palabras en la base y level_mastery dice %', v_mastery.total_words;
  end if;

  -- 3. HSK 1 con su mazo: el camino no pasa de HSK 1 ...
  perform public.add_level_deck(1);
  if exists (select 1 from public.study_units() where hsk_level <> 1) then
    raise exception 'con sólo el mazo de HSK 1 el camino no debe salir de HSK 1';
  end if;

  -- 5. ... y, si pide ya el mazo de HSK 2, continúa en 2.x.
  select * into v_result from public.add_level_deck(2);
  if not v_result.created then
    raise exception 'add_level_deck(2) debía crear el mazo de HSK 2';
  end if;
  select * into v_result from public.add_level_deck(2);
  if v_result.created then
    raise exception 'add_level_deck(2) dos veces no debe crear dos mazos';
  end if;
  if not exists (select 1 from public.study_units() where hsk_level = 2) then
    raise exception 'con el mazo de HSK 2 el camino debe seguir en 2.x';
  end if;
  select * into v_unit from public.active_unit();
  if v_unit.hsk_level <> 1 then
    raise exception 'en HSK 1 la unidad activa sigue siendo de HSK 1, es de HSK %', v_unit.hsk_level;
  end if;

  -- 4. Subir dos veces desde 1 sube un nivel y no duplica el mazo.
  select * into v_result from public.promote_level(1);
  if not v_result.promoted or v_result.current_level <> 2 then
    raise exception 'promote_level(1) debía subir a 2: %', row_to_json(v_result);
  end if;
  select * into v_result from public.promote_level(1);
  if v_result.promoted or v_result.current_level <> 2 then
    raise exception 'promote_level(1) por segunda vez no debe subir: %', row_to_json(v_result);
  end if;

  select current_level into v_level from public.user_settings where user_id = auth.uid();
  if v_level <> 2 then
    raise exception 'el nivel debía quedar en 2, está en %', v_level;
  end if;
  if not (select level_up_pending from public.user_settings where user_id = auth.uid()) then
    raise exception 'tras subir, level_up_pending debe ser true';
  end if;

  select count(*) into v_decks
  from public.decks d
  join public.deck_templates t on t.id = d.source_template_id
  where d.user_id = auth.uid() and t.hsk_level = 2;
  if v_decks <> 1 then
    raise exception 'debía haber un solo mazo de HSK 2, hay %', v_decks;
  end if;

  -- Ya en HSK 2, la unidad activa es de HSK 2 aunque queden unidades de HSK 1.
  select * into v_unit from public.active_unit();
  if v_unit.hsk_level <> 2 then
    raise exception 'en HSK 2 la unidad activa debe ser de HSK 2, es de HSK %', v_unit.hsk_level;
  end if;

  -- No se sube a un nivel sin palabras.
  update public.user_settings set current_level = 3 where user_id = auth.uid();
  select * into v_result from public.promote_level(3);
  if v_result.promoted then
    raise exception 'no se sube a HSK 4 sin palabras en la base';
  end if;
  update public.user_settings set current_level = 2 where user_id = auth.uid();

  -- 6. El ritmo de examen da más palabras nuevas que el ajuste.
  select count(*) into v_count
  from public.build_review_queue_mode('learn', null, 'recognition', 40);
  if v_count <> 10 then
    raise exception 'sin ritmo, Learn debía dar 10 nuevas, dio %', v_count;
  end if;
  select count(*) into v_count
  from public.build_review_queue_mode('learn', null, 'recognition', 40, 25);
  if v_count <> 25 then
    raise exception 'con ritmo 25, Learn debía dar 25 nuevas, dio %', v_count;
  end if;
  select count(*) into v_count
  from public.build_review_queue_mode('learn', null, 'recognition', 40)
  where word_id in (select id from public.words where hsk_level <> 2);
  if v_count <> 0 then
    raise exception 'en HSK 2 las palabras nuevas salen de HSK 2; hay % de otro nivel', v_count;
  end if;
end;
$$;

rollback;
