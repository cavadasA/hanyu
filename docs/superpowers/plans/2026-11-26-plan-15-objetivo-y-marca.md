# Plan 15 — Objetivo del usuario y marca: plan de implementación

> **Para agentes:** se ejecuta en directo con superpowers:executing-plans, sin subagentes, en `master`, sin worktree ni rama y sin push. Los pasos usan casillas (`- [ ]`).

**Objetivo:** sustituir «tu examen de HSK 2» por un objetivo explícito del usuario (nivel actual, aprender o examen de HSK N) y quitar el «HSK 2» fijo de la interfaz.

**Arquitectura:** `user_settings` gana `goal` y `exam_level` por migración (`current_level` ya existía, con valor por defecto 2 y techo de la frontera de unidades y de las lecturas). El onboarding fija `current_level`, `goal`, `exam_level` y `exam_date`, y crea sólo el mazo del nivel actual. El planificador de `packages/domain` decide si Hoy enseña el simulacro: con `goal = 'exam'` o cuando el nivel actual está casi completo (constante con su test).

**Tecnología:** Expo 57 / React Native (jest + Testing Library), `packages/domain` y `packages/data` (vitest), Supabase local (Postgres, migraciones en `supabase/migrations/`).

**Spec:** `docs/PLAN_MAESTRO_MULTINIVEL.md`, sección «Plan 15».

## Restricciones globales

- Interfaz en español de España, tuteando. Los textos legales (`apps/mobile/src/legal/texts.ts`) no cambian.
- Commits uno por tarea, en español, `feat(area): ...`, con `git commit -m "..." -- <rutas>` y la línea `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Nunca `git add -A`, `stash`, `checkout`, `reset` ni `rebase`.
- No tocar los ficheros del Plan 17, que corre a la vez: validadores de `packages/domain` (`exam/validate.ts`, `reading/*`, `communicative/*`…), catálogos y `server/db/seeds/*`. Tampoco las lecturas sin commitear de la auditoría (`server/db/seeds/readings/`, `content/audio/readings/`, `reading-series.json`). `packages/domain/src/index.ts` no se toca: lo nuevo del planificador sale de `planner/plan.ts`, que ya se exporta.
- Niveles que la interfaz ofrece: 1, 2 y 3 (`OFFERED_LEVELS`). La base admite 1–6, como `current_level`, para que añadir un nivel sea sólo contenido.
- Repo público: ningún secreto.

## Decisiones

- **Migración `2026112618_user_goal.sql`:**
  - `goal text not null default 'learn' check (goal in ('learn','exam'))`;
  - `exam_level integer check (exam_level between 1 and 6)`, más `check (goal = 'exam' or exam_level is null)`;
  - `current_level` pasa a `default 1` (antes 2): quien empieza una app «de cero» empieza en HSK 1;
  - usuarios existentes: con `exam_date` → `goal = 'exam'`, `exam_level = 2` (se registraron en una app de HSK 2 y pusieron fecha); sin fecha → `'learn'`. Su `current_level` no cambia.
- **Capa de datos:** `goal` inválido → `'learn'`; `exam_level` se limita a 1–6 y se anula si `goal = 'learn'`.
- **Ubicación sin diagnóstico:** «Empiezo de cero» → nivel 1. «Elijo mi nivel» → HSK 1, 2 o 3. «Ya sé algo» → diagnóstico actual (12 palabras de HSK 1 y 2); `placeFromDiagnostic` da nivel 2 si reconoce al menos 5 de las 6 de HSK 1 y nivel 1 en otro caso; saltarlo sin respuestas da nivel 1. El diagnóstico multinivel es del Plan 16.
- **Mazos:** `createStudyPlan([current_level])`. `DiagnosticScreen` (desde Tarjetas vacías) usa también el nivel actual de los ajustes.
- **Simulacro en Hoy:** `buildDailyPlan` recibe `goal`, `exam_level` y `level_progress: { settled_units: number; total_units: number } | null`. El paso `exam` sólo se añade si `goal === 'exam'` (payload `{ exam_date, level: exam_level, purpose: 'exam' }`) o si `isLevelNearlyComplete(level_progress)` (payload `{ exam_date: null, level: current_level, purpose: 'level_check' }`). `LEVEL_NEARLY_COMPLETE_RATIO = 0.9`. Sin `goal` (llamadas antiguas) se comporta como `'learn'`.
- **Progreso del nivel en `getToday`:** RPC nueva `level_unit_progress(p_level)` (migración `2026112619_level_unit_progress.sql`), que devuelve `total_units` y `settled_units` del nivel con el mismo criterio de «asentada» que `study_units()`. Al principio se restaban las filas de `study_units()`, pero esa función omite las unidades bloqueadas por un prerrequisito de gramática (6 en HSK 2 y 7 en HSK 3), que así contaban como asentadas; se cambió en la revisión final. Si algo falla → `null` (no se ofrece la prueba de nivel).
- **Textos:** el paso de Hoy se llama «Simulacro»; subtítulo con examen y fecha «Tu examen de HSK 3: 17 de diciembre de 2026», sin fecha «Cuando quieras: te dice dónde estás», como prueba de nivel «Casi has terminado HSK N: comprueba tu nivel». Etiqueta de Hoy `HSK ${current_level}` (con espacio, sin `?? 2`).

## Inventario «HSK 2» literal en la interfaz (antes, sin tests)

`grep -rnE "HSK ?2" apps/mobile/src apps/mobile/app apps/mobile/app.json | grep -v "\.test\."`:

| Fichero | Texto | Acción |
|---|---|---|
| `src/ui/AuthScaffold.tsx:49` | «HSK 2 EN ESPAÑOL» | «CHINO EN ESPAÑOL» |
| `app/(auth)/welcome.tsx:20` | «Prepara el HSK 2 en español» | «Aprende chino en español» |
| `app/(auth)/welcome.tsx:11` | «Simulacros del examen HSK 2 con el formato 3.0…» | «Simulacros del examen HSK con el formato 3.0…» |
| `src/onboarding/OnboardingFlow.tsx:93` | «Así vas a preparar el HSK 2» | onboarding nuevo |
| `src/screens/TodayScreen.tsx:123` | «Simulacro HSK 2» | «Simulacro» |
| `src/screens/PracticeHomeScreen.tsx:23,25` | «Simulacro HSK 2» | «Simulacro» / «Hacer un simulacro» |
| `src/screens/ExercisesScreen.tsx:83` | «Simulacro HSK 2» | «Simulacro» |
| `src/screens/CardsScreen.tsx:733` | «Prepara tu plan de estudio de HSK 2» (+ «HSK 1–2») | «Prepara tu plan de estudio» |
| `src/exam/ExamRunner.tsx:256` | «Simulacro HSK 2 · forma X» | `Simulacro HSK ${form.level}` (dato) |
| `src/screens/WordsScreen.tsx:21` | filtro `{ label: 'HSK 2', value: 2 }` | se queda: es una opción de filtro por nivel |
| `src/exam/parts.tsx:1`, `ExamRunner.tsx:1` | comentarios | se quedan: no son interfaz |
| `src/legal/texts.ts:76,91` | textos legales | se quedan: el plan maestro dice que no cambian |

## Review Focus

1. Usuario que elige «examen» y vuelve atrás a «aprender»: no debe guardarse `exam_level` ni `exam_date` → test en Tarea 4.
2. Pulsar dos veces «Empezar» al final no crea dos planes (ya existía) → se conserva en Tarea 4.
3. Usuario existente sin `goal` en la fila (base sin migrar) → `normalizeSettings` da `'learn'`, test en Tarea 1.
4. `study_units` o el recuento de unidades fallan → Hoy carga sin prueba de nivel, test en Tarea 3.
5. Nivel sin unidades (`total_units = 0`) → no está «casi completo», test en Tarea 2.

---

### Tarea 1: migración y ajustes

**Ficheros:**
- Crear: `supabase/migrations/2026112618_user_goal.sql`
- Modificar: `packages/data/src/repositories/settings.ts`, `packages/data/src/database.types.ts` (`user_settings` Row/Insert/Update), `packages/data/src/types.ts` (tipo de ajustes, si lo declara)
- Test: `packages/data/src/repositories/settings.test.ts`

**Produce:** `getSettings()` devuelve también `goal: 'learn' | 'exam'` y `exam_level: number | null`; `updateSettings({ current_level, goal, exam_level, exam_date, onboarding_completed })`. `DEFAULT_SETTINGS.current_level = 1`, `goal = 'learn'`, `exam_level = null`.

- [x] Tests (fallan): `normaliza goal inválido a learn y exam_level fuera de rango`; `sin goal en la fila da learn y exam_level null`; `con goal learn anula exam_level al guardar`; `guarda goal exam con exam_level 3`.
- [x] Implementar en `settings.ts` (`SETTINGS_COLUMNS` con `goal, exam_level`).
- [x] Escribir la migración; aplicarla al Supabase local (`npx supabase migration up` o `db reset` si hace falta) y comprobar con `psql` que las columnas y los checks existen.
- [x] `npx vitest run packages/data/src/repositories/settings.test.ts` en verde.
- [x] Commit `feat(ajustes): objetivo del usuario (goal, exam_level) y nivel inicial 1`.

### Tarea 2: el planificador decide el simulacro

**Ficheros:** Modificar `packages/domain/src/planner/plan.ts`; test `packages/domain/src/planner/plan.test.ts`.

**Produce:** `export const LEVEL_NEARLY_COMPLETE_RATIO = 0.9`; `export function isLevelNearlyComplete(progress: { settled_units: number; total_units: number } | null | undefined): boolean`; `DailyPlanInput` gana `goal?: 'learn' | 'exam'`, `exam_level?: number | null`, `current_level?: number`, `level_progress?: {…} | null`.

- [x] Tests (fallan): `sin objetivo de examen ni nivel casi completo no hay paso de simulacro`; `con goal exam hay paso con exam_date y level = exam_level y purpose exam`; `con el nivel al 90 % hay paso purpose level_check con el nivel actual`; `isLevelNearlyComplete: 0 unidades → false; 9/10 → true; 8/10 → false`. Ajustar los tests existentes que esperaban siempre el paso `exam` (pasan `goal: 'exam'`).
- [x] Implementar.
- [x] `npx vitest run packages/domain/src/planner` en verde.
- [x] Commit `feat(plan): el simulacro de Hoy sólo con examen o con el nivel casi completo`.

### Tarea 3: `getToday` pasa objetivo y progreso del nivel

**Ficheros:** Modificar `packages/data/src/repositories/today.ts`; test `packages/data/src/repositories/today.test.ts`.

- [x] Tests (fallan): `pasa goal y exam_level al plan: con goal exam aparece el simulacro`; `con goal learn y el nivel casi completo ofrece la prueba de nivel`; `si study_units falla, Hoy carga sin simulacro`.
- [x] Implementar `loadLevelProgress(client, level): Promise<{ settled_units; total_units } | null>` con `study_units` y un `count` de `unit` (`head: true`), envuelto en `try`.
- [x] `npx vitest run packages/data/src/repositories/today.test.ts` en verde.
- [x] Commit `feat(hoy): el plan diario conoce el objetivo y el progreso del nivel`.

### Tarea 4: onboarding rehecho

**Ficheros:**
- Crear: `apps/mobile/src/onboarding/placement.ts` + `placement.test.ts`
- Modificar: `OnboardingFlow.tsx`, `OnboardingFlow.test.tsx`, `DiagnosticStep.tsx` (`TARGET_LEVELS` → `DIAGNOSTIC_LEVELS`), `apps/mobile/src/screens/DiagnosticScreen.tsx` (+ test)

**Produce:** `OFFERED_LEVELS = [1, 2, 3] as const`; `placeFromDiagnostic(answers: DiagnosticAnswer[], levelOf: (wordId: number) => number | undefined): 1 | 2`. `DiagnosticStep.onDone(results, words)` pasa también las palabras vistas, para saber su nivel.

Pasos (`Paso N de 4`):
1. Bienvenida: «Aprende chino en español, paso a paso» y tres líneas (Hoy, repasos, niveles HSK 1→3 con simulacro opcional).
2. «¿Desde dónde empiezas?»: «Empiezo de cero» (HSK 1) / «Ya sé algo» (diagnóstico de un minuto) / «Elijo mi nivel» (abre HSK 1 · HSK 2 · HSK 3). «Continuar» va al diagnóstico o a 3.
3. «¿Para qué estudias?»: «Para aprender» / «Para un examen HSK» (abre nivel del examen, por defecto el actual, y calendario opcional con «Aún no tengo fecha»). «Crear mi plan».
4. «Tu plan está listo»: resumen «Empiezas en HSK N» y «Objetivo: aprender» o «Objetivo: examen de HSK M · 17 de diciembre de 2026»; botón «Empezar» → `markOnboarded()` y `/today`.

Al pulsar «Crear mi plan»: `createStudyPlan([level])`, `submitDiagnostic` si hubo respuestas, `updateSettings({ current_level, goal, exam_level, exam_date, onboarding_completed: true })`.

- [x] Tests (fallan) de `placement`: `5 de 6 de HSK 1 → 2`; `4 de 6 → 1`; `sin respuestas → 1`.
- [x] Tests (fallan) del flujo: `de cero y para aprender: crea el plan de HSK 1 y guarda goal learn`; `elijo HSK 3 y examen de HSK 3 con fecha: plan de HSK 3 y ajustes con exam_level 3 y fecha`; `ya sé algo: diagnóstico, manda lo reconocido y ubica`; `examen y vuelta a aprender no guarda exam_level ni fecha`; `«Atrás» conserva lo elegido`; `no deja continuar sin elegir`; `pulsar dos veces «Crear mi plan» no crea dos planes`; `el resumen dice el nivel y el objetivo y «Empezar» abre Hoy`.
- [x] Implementar. `DiagnosticScreen` lee `settings.getSettings().current_level` y crea ese plan; su test se ajusta.
- [x] `cd apps/mobile && npx jest src/onboarding src/screens/DiagnosticScreen` en verde.
- [x] Commit `feat(onboarding): desde dónde empiezas y para qué, con el plan del nivel actual`.

### Tarea 5: Hoy enseña el nivel y el simulacro según el objetivo

**Ficheros:** Modificar `apps/mobile/src/screens/TodayScreen.tsx`; test `TodayScreen.test.tsx`.

- [x] Tests (fallan): `la etiqueta muestra el nivel actual («HSK 3»)`; `el paso se llama Simulacro y dice «Tu examen de HSK 3: …»`; `como prueba de nivel dice «Casi has terminado HSK 1: comprueba tu nivel»`; `sin paso exam no hay tarjeta de simulacro`.
- [x] Implementar (`STEP_LABELS.exam = 'Simulacro'`, `examSub(payload)`, badge `HSK ${current_level}`).
- [x] `npx jest src/screens/TodayScreen` en verde.
- [x] Commit `feat(hoy): etiqueta del nivel actual y simulacro según el objetivo`.

### Tarea 6: marca sin «HSK 2»

**Ficheros:** `AuthScaffold.tsx`, `app/(auth)/welcome.tsx`, `PracticeHomeScreen.tsx`, `ExercisesScreen.tsx`, `CardsScreen.tsx`, `ExamRunner.tsx`, y sus tests si buscan esos textos.

- [x] Ajustar los tests que buscan los textos viejos a los nuevos (fallan).
- [x] Cambiar los textos según la tabla del inventario.
- [x] Repetir el grep del inventario: sólo quedan el filtro de `WordsScreen`, comentarios y `legal/texts.ts`.
- [x] `cd apps/mobile && npx jest` en verde.
- [x] Commit `feat(marca): chino en español, sin «HSK 2» fijo en la interfaz`.

### Tarea 7: verificación

- [x] `npm test` en la raíz con exit 0 (si falla por ficheros de otra sesión, comprobar que no son míos y anotarlo).
- [x] Simulador iPhone 18 Pro contra el Supabase local («Cómo reproducir» en `docs/PRUEBA_INTEGRAL_2026-11.md`):
  - recorrido A: cuenta nueva, «Empiezo de cero», «Para aprender» → Hoy con «HSK 1», sin simulacro;
  - recorrido B: cuenta nueva, «Elijo mi nivel» HSK 3, «Para un examen» HSK 3 con fecha → Hoy con «HSK 3» y «Simulacro · Tu examen de HSK 3: …».
  - Capturas en `docs/plan-15-objetivo-y-marca/`.
- [x] Anotar en este plan el resultado y lo que queda para el Plan 16; commit `docs(plan-15): ...`.

## Resultado (27-nov-2026)

Commits: `3619fc0` (plan), `12995ac` (migración y ajustes), `ebe7ff0` (planificador), `66ab6fa` (Hoy en datos), `332712b` (onboarding), `ad197ea` (Hoy en la app), `f9121bf` (marca), `1a4df59` (progreso del nivel con prerrequisitos, de la revisión final) y el de este cierre, que también cambia una pista del onboarding.

Migraciones nuevas: `supabase/migrations/2026112618_user_goal.sql` y `2026112619_level_unit_progress.sql`. Se aplicaron al Supabase local con `psql` y se registraron en `supabase_migrations.schema_migrations`, sin `db reset` para no borrar datos de otras sesiones.

Tests:
- `packages/domain` 388/388, `packages/data` 195/195, `apps/mobile` jest 595/595.
- `npm test` en la raíz sale con 1 por dos tests de `scripts/` que no son de este plan: `build-readings.test.js` y `reading-questions.test.js`. Fallan por las lecturas nuevas sin commitear de otra sesión (`server/db/seeds/readings/*`), que aún no tienen audio ni pregunta inferencial.

Inventario «HSK 2» después (sin tests): sólo quedan el filtro de `WordsScreen` (una opción por nivel), comentarios de `exam/*.tsx` y los textos legales, que no cambian.

Simulador iPhone 18 Pro contra el Supabase local. Capturas en `docs/plan-15-objetivo-y-marca/`:
- **A · de cero, para aprender** (`a1`–`a7`). Base: `current_level=1`, `goal=learn`, sin `exam_level` ni fecha, mazo «HSK 1» con 300 palabras. Hoy lleva la etiqueta «HSK 1», 10 palabras nuevas y ningún paso de simulacro. Práctica dice «Simulacro», sin nivel fijo.
- **B · elijo HSK 3, examen de HSK 3 el 19-dic-2026** (`b1`–`b5`). Base: `current_level=3`, `goal=exam`, `exam_level=3`, `exam_date=2026-12-19`, mazo «HSK 3» con 506 palabras. Hoy lleva «HSK 3» y el paso «Simulacro · Tu examen de HSK 3: 19 de diciembre de 2026».
- El acceso dice «CHINO EN ESPAÑOL» (`00`).

## Para el Plan 16 (lo que este plan deja abierto)

- **Visto en el recorrido B:** con «Elijo mi nivel» HSK 3, la unidad activa de Hoy es 方位名词, una unidad de HSK 1, mientras que las palabras nuevas salen del mazo de HSK 3. Es el caso de abajo y se nota en la primera pantalla.
- Tú sigue ofreciendo «Nivel actual» de 1 a 6, aunque sólo hay contenido de 1 a 3, y no deja cambiar el objetivo ni el nivel del examen.

- El diagnóstico sigue siendo de HSK 1 y 2 (`DIAGNOSTIC_LEVELS`) y sólo ubica en 1 o 2.
- Quien elige HSK 2 o 3 tiene sólo ese mazo; `study_units()` y `active_unit()` siguen recorriendo desde 1.1, así que la unidad activa puede ser de un nivel inferior al del mazo. El camino continuo y el salto de unidades sabidas son del Plan 16.
- El nivel no sube solo; `LEVEL_NEARLY_COMPLETE_RATIO` sólo decide si Hoy ofrece la prueba de nivel.
- `ExamRunner` sigue pidiendo la forma de nivel 2 (`getExamForm(2, …)`): el simulacro por nivel es del Plan 18.
- Tú no deja cambiar el objetivo ni el nivel (sólo la fecha).
