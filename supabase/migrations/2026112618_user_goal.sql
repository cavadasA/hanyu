-- Plan 15: el objetivo del usuario sustituye a «tu examen de HSK 2».
--
-- - current_level (ya existía, techo de la frontera de unidades y de las
--   lecturas) pasa a empezar en 1: la app enseña chino de cero por niveles.
-- - goal: 'learn' (aprender, sin nada del examen que no se pida) o 'exam'.
-- - exam_level: nivel del examen que se prepara; sólo con goal = 'exam'.
--   Admite 1–6, como current_level, para que añadir un nivel sea contenido.
-- - exam_date se conserva tal cual.
--
-- Quien ya existía y había puesto fecha de examen se registró en una app de
-- HSK 2: queda con goal = 'exam' y exam_level = 2. El resto, 'learn'. Su
-- current_level no cambia.

alter table public.user_settings alter column current_level set default 1;

alter table public.user_settings
  add column if not exists goal text not null default 'learn',
  add column if not exists exam_level integer;

alter table public.user_settings drop constraint if exists user_settings_goal_check;
alter table public.user_settings
  add constraint user_settings_goal_check check (goal in ('learn', 'exam'));

alter table public.user_settings drop constraint if exists user_settings_exam_level_check;
alter table public.user_settings
  add constraint user_settings_exam_level_check check (
    (exam_level is null or exam_level between 1 and 6)
    and (goal = 'exam' or exam_level is null)
  );

update public.user_settings
set goal = 'exam', exam_level = 2
where exam_date is not null and goal = 'learn';
