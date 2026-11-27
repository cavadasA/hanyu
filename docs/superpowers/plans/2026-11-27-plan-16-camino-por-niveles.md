# Plan 16 — Camino por niveles: plan de implementación

> **Para agentes:** se ejecuta en directo con superpowers:executing-plans, sin subagentes, en `master`, sin worktree ni rama y sin push. Los pasos usan casillas (`- [x]`).

**Objetivo:** que el nivel avance solo. Las unidades forman un camino continuo 1.x → 2.x → 3.x, `current_level` sube al cumplir un umbral explícito, el mazo del nivel siguiente llega al subir, el diagnóstico ubica entre HSK 1 y 3, el plan de Hoy sale del nivel actual (y acelera con un examen de nivel superior con fecha) y Progreso enseña el nivel.

**Arquitectura:** las reglas viven en `packages/domain/src/planner/level.ts` (umbral, ritmo de examen, preparación, ubicación del diagnóstico), con sus tests, y se reexportan desde `planner/plan.ts` para no tocar `index.ts`. La base da los recuentos (RPC `level_mastery`), añade mazos por nivel (`add_level_deck`), sube de nivel de forma atómica (`promote_level`) y acota el camino de unidades al nivel actual y a los mazos activos. `packages/data` une las dos cosas: `getToday` comprueba la subida antes de planificar y la cola de aprendizaje recibe el ritmo de examen.

**Tecnología:** Expo 57 / React Native (jest + Testing Library), `packages/domain` y `packages/data` (vitest), Supabase local (Postgres 17, migraciones en `supabase/migrations/`, pruebas SQL en `supabase/tests/`).

**Spec:** `docs/PLAN_MAESTRO_MULTINIVEL.md`, sección «Plan 16». Base: Plan 15 (`docs/superpowers/plans/2026-11-26-plan-15-objetivo-y-marca.md`), sección «Para el Plan 16».

## Restricciones globales

- Interfaz en español de España, tuteando.
- Commits uno por tarea, en español, con `git commit -m "..." -- <rutas>` y la línea `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Nunca `git add -A`, `stash`, `checkout`, `reset` ni `rebase`. Antes de commitear un fichero compartido, `git diff -- <ruta>` debe enseñar sólo cambios míos.
- No tocar ficheros de los planes que corren a la vez: 18 (`exam*`, `apps/mobile/src/exam/`, `ExamReadinessCard`), 19 (`server/db/seeds/communicative/`, `exercises/`), 20 (`server/db/seeds/readings/`, `content/audio/readings/`, `reading-series.json`, `scripts/build-readings*`, `scripts/level-coverage*`).
- `packages/domain/src/index.ts` no se toca: `planner/plan.ts` reexporta `./level`.
- Las migraciones se aplican al Supabase local con `psql` (`/opt/homebrew/opt/libpq/bin/psql postgresql://postgres:postgres@127.0.0.1:56322/postgres`) y se registran en `supabase_migrations.schema_migrations`, sin `db reset` (hay datos de otras sesiones).
- Repo público: ningún secreto.

## Decisiones

- **Umbral de subida** (`packages/domain/src/planner/level.ts`):
  - `LEVEL_UP_WORD_RATIO = 0.8`: el 80 % de las palabras del nivel (tabla `words`, sílabo: 300/203/506) con reconocimiento asentado;
  - `LEVEL_UP_GRAMMAR_RATIO = 1`: toda la gramática del nivel vista (49/59/57 puntos);
  - «asentado» es el mismo criterio que las unidades: estabilidad de reconocimiento ≥ `unit_completion_stability_days()` (21) o suspendida (lo que el diagnóstico marca como sabido);
  - «vista» es lo que `getGrammarStudyState` ya llama estudiada: estado de gramática `review` o suspendido (`mark_grammar_studied`).
  - Se sube un nivel cada vez, y sólo si el siguiente tiene palabras en la base: añadir HSK 4 sería sólo contenido.
- **Subida:** la decide el dominio y la ejecuta `getToday` antes de planificar, con la RPC `promote_level(p_from)`: sube `current_level` sólo si sigue siendo `p_from` (dos cargas a la vez no suben dos niveles), marca `level_up_pending = true` y añade el mazo del nivel nuevo. Hoy enseña el aviso hasta que se pulsa «Entendido» (`level_up_pending = false`).
- **Mazos:** `add_level_deck(p_level)` es idempotente: si un mazo activo ya contiene palabras de ese nivel no hace nada; si no, crea el mazo desde la plantilla `deck_templates.hsk_level = p_level` (o un mazo «HSK N» con las palabras del nivel si no hay plantilla). «Antes si lo pide»: Progreso ofrece «Añadir ya el mazo de HSK N+1», y cambiar el nivel en Tú añade el de ese nivel.
- **Camino de unidades:** `study_units()` (y con ella `active_unit()` y la frontera de aprendizaje) recorre las unidades con `current_level ≤ hsk_level ≤ techo`, donde el techo es el mayor nivel con mazo activo (plantilla por nivel o palabras del mazo por defecto), nunca menor que `current_level`. Orden de siempre: unidades con palabras primero, por nivel y `order_idx`. Así quien elige HSK 3 empieza en 3.x, quien adelanta el mazo de HSK 2 sigue de 1.x a 2.x, y quien sube a HSK 2 deja de ver unidades de HSK 1 como activas.
  - Consecuencia aceptada: al subir con el 80 %, las palabras de HSK 1 aún sin introducir ya no salen como nuevas. Las introducidas siguen en repaso.
  - **Usuarios de antes** (el onboarding viejo creaba HSK 1 + 2 con `current_level = 2`): la migración baja `current_level` al menor nivel de las palabras de su mazo por defecto. Si ya cumplen el umbral, la primera carga de Hoy los sube otra vez.
- **Repasos:** salen de todo lo aprendido en los mazos activos, como hoy. Subir de nivel nunca desactiva el mazo anterior. No se cambia `build_review_queue`.
- **Lectura:** el plan elige del nivel actual (ideal, o con ayuda); sólo si no queda ninguna lectura del nivel actual por leer, del anterior. `RankableContent` gana `hsk_level?`.
- **Expresión:** las tareas comunicativas del nivel actual van primero (`preferLevel`); si no hay, las del nivel más alto por debajo, como hoy (HSK 1 y 3 aún no tienen tareas: Plan 19).
- **Ritmo de examen** (`examPace`): con `goal = 'exam'`, `exam_level > current_level` y fecha futura:
  - palabras pendientes = palabras sin introducir de los niveles `current_level..exam_level`;
  - días útiles = días hasta el examen − `EXAM_REVIEW_BUFFER_DAYS` (7), mínimo 1;
  - ritmo = `ceil(pendientes / días útiles)`, entre el ajuste del usuario y `EXAM_PACE_MAX_NEW_PER_DAY` (30);
  - `accelerated` si el ritmo supera el ajuste; `reachable` si no hace falta pasar de 30.
  - La cola de aprendizaje recibe `p_new_per_day` (nuevo parámetro opcional de `build_review_queue_mode`); el ajuste del usuario no se toca.
  - Hoy lo dice bajo «Palabras nuevas»: «Ritmo de examen: 25 al día para llegar a HSK 3 el 19 de diciembre de 2026.» Si no llega: «Ritmo de examen: 30 al día, el máximo. Aun así no da tiempo a ver todo HSK 3 antes del 19 de diciembre de 2026.»
- **Preparación para el examen** (`examReadiness`): palabras asentadas y gramática vista de los niveles 1..`exam_level` (el sílabo es acumulativo); porcentaje = palabras asentadas / palabras totales de esos niveles.
- **Diagnóstico multinivel:** adaptativo, 6 palabras por nivel (`DIAGNOSTIC_WORDS_PER_LEVEL`), repartidas por frecuencia dentro del nivel (`diagnosticPositions(total, 6)`). Empieza en HSK 1; si reconoce ≥ 5 de 6 (`DIAGNOSTIC_PASS`), pasa al siguiente, hasta HSK 3. Ubicación = `min(3, 1 + niveles superados seguidos)`. Saltarlo sin respuestas = HSK 1. Vive en el dominio para que añadir un nivel sea pasar otra lista de niveles.
- **Tú:** «Nivel actual» ofrece sólo `OFFERED_LEVELS` (1–3); cambiarlo añade el mazo de ese nivel. Cambiar el objetivo o el nivel del examen desde Tú queda fuera (pendiente anotado).

## Review Focus

1. Dos cargas de Hoy a la vez con el umbral cumplido → sube un solo nivel (`promote_level` con guardia en `current_level`) — prueba SQL en Tarea 3.
2. Nivel máximo con contenido (HSK 3 completo) → no sube a 4 ni falla — test en Tarea 4.
3. Examen con fecha pasada o del mismo nivel → no acelera — test en Tarea 1.
4. `level_mastery` falla (base sin migrar) → Hoy carga sin subida ni ritmo — test en Tarea 4.
5. Quien adelanta el mazo de HSK 2 y luego sube → no se duplica el mazo — prueba SQL en Tarea 3.

---

### Tarea 1: reglas de nivel en el dominio

**Ficheros:** Crear `packages/domain/src/planner/level.ts` y `level.test.ts`; modificar `planner/plan.ts` (una línea `export * from './level';`).

**Produce:**
```ts
export const LEVEL_UP_WORD_RATIO = 0.8;
export const LEVEL_UP_GRAMMAR_RATIO = 1;
export const EXAM_REVIEW_BUFFER_DAYS = 7;
export const EXAM_PACE_MAX_NEW_PER_DAY = 30;
export const DIAGNOSTIC_WORDS_PER_LEVEL = 6;
export const DIAGNOSTIC_PASS = 5;
export interface LevelMastery { level: number; total_words: number; settled_words: number; introduced_words: number; total_grammar: number; seen_grammar: number }
export interface LevelUpStatus { ready: boolean; words_needed: number; grammar_needed: number; words_target: number }
export function levelUpStatus(m: LevelMastery): LevelUpStatus
export function nextLevelToPromote(current: number, masteries: LevelMastery[]): number | null // current+1 si current listo y current+1 con total_words > 0
export interface ExamPace { new_per_day: number; base_new_per_day: number; accelerated: boolean; reachable: boolean; remaining_words: number; days_left: number; exam_level: number; exam_date: string }
export function examPace(input: { goal: 'learn'|'exam'; exam_level: number|null; exam_date: string|null; current_level: number; today: string; base_new_per_day: number; masteries: LevelMastery[] }): ExamPace | null
export interface ExamReadiness { exam_level: number; settled_words: number; total_words: number; seen_grammar: number; total_grammar: number; percent: number }
export function examReadiness(masteries: LevelMastery[], examLevel: number): ExamReadiness | null // null si falta algún nivel 1..examLevel
export interface DiagnosticLevelAnswer { level: number; known: boolean }
export function placeFromDiagnostic(answers: DiagnosticLevelAnswer[], levels: readonly number[]): number
export function nextDiagnosticLevel(answers: DiagnosticLevelAnswer[], levels: readonly number[]): number | null
export function diagnosticPositions(total: number, count: number): number[]
export function preferLevel<T extends { hsk_level: number }>(items: T[], level: number): T[]
```

- [x] Tests (fallan), en `level.test.ts`:
  - `levelUpStatus`: 240/300 asentadas y 49/49 gramática → `ready`; 239/300 → no, `words_needed = 1`; 300/300 y 48/49 → no, `grammar_needed = 1`; `total_words = 0` → no.
  - `nextLevelToPromote`: listo en 1 y nivel 2 con palabras → 2; listo en 3 sin nivel 4 → null; no listo → null.
  - `examPace`: HSK 1 → examen HSK 3 el 2026-12-19, hoy 2026-11-27, ajuste 10, pendientes 300+203+506−0 → días útiles 15, ritmo 30, `reachable = false`; pendientes 150 → ritmo 10 (=ajuste), `accelerated = false`; pendientes 300 → 20, `accelerated`; `goal learn` → null; `exam_level = current_level` → null; fecha pasada → null; sin fecha → null; quedan 3 días → días útiles 1.
  - `examReadiness`: suma niveles 1..3; falta el nivel 2 → null; `percent` redondeado a entero.
  - `placeFromDiagnostic`: [] → 1; 5/6 de HSK 1 y 4/6 de HSK 2 → 2; 6/6, 5/6 y 2/6 → 3; 6/6, 6/6, 6/6 → 3 (no hay 4); 4/6 de HSK 1 → 1.
  - `nextDiagnosticLevel`: [] → 1; 6 respuestas de HSK 1 con 5 sabidas → 2; con 4 → null; 6 de HSK 3 → null; 3 respuestas de HSK 1 → 1.
  - `diagnosticPositions(300, 6)` → `[25, 75, 125, 175, 225, 275]`; `(4, 6)` → `[0, 1, 2, 3]`; `(0, 6)` → `[]`.
  - `preferLevel`: con elementos del nivel → sólo esos; sin ellos → los del nivel más alto por debajo; sin ninguno por debajo → [].
- [x] Implementar.
- [x] `npx vitest run packages/domain/src/planner` en verde.
- [x] Commit `feat(nivel): umbral de subida, ritmo de examen y diagnóstico multinivel en el dominio`.

### Tarea 2: el plan diario sale del nivel actual

**Ficheros:** Modificar `packages/domain/src/planner/rank.ts` (`RankableContent.hsk_level?: number`), `planner/plan.ts`; test `planner/plan.test.ts`.

**Produce:** `DailyPlanInput.pace?: ExamPace | null`; el paso `new_items` lleva `payload.pace` cuando `pace.accelerated || !pace.reachable`.

- [x] Tests (fallan): `con current_level 2 elige la lectura ideal de HSK 2 aunque haya una de HSK 1 mejor`; `sin lecturas de HSK 2 sin leer, elige del nivel anterior`; `sin current_level ni hsk_level se comporta como antes`; `con ritmo acelerado, palabras nuevas lleva pace`; `con ritmo no acelerado y alcanzable no lleva pace`.
- [x] Implementar: lecturas del nivel actual (`hsk_level === current_level` o sin nivel) primero (`best`, luego `closestWithHelp`), y sólo después el resto.
- [x] `npx vitest run packages/domain` en verde.
- [x] Commit `feat(plan): lectura del nivel actual y ritmo de examen en Hoy`.

### Tarea 3: migración del camino por niveles

**Ficheros:** Crear `supabase/migrations/2026112701_level_path.sql`, `supabase/tests/level_path.sql`; modificar `scripts/run-supabase-tests.js` (añadir `level_path.sql` a la lista).

**Produce (SQL):**
- `user_settings.level_up_pending boolean not null default false`;
- `level_mastery(p_levels integer[]) returns table(level, total_words, settled_words, introduced_words, total_grammar, seen_grammar)` (todas `integer`), una fila por nivel pedido aunque esté vacío;
- `add_level_deck(p_level integer) returns table(deck_id uuid, created boolean)`;
- `promote_level(p_from integer) returns table(promoted boolean, current_level integer, deck_id uuid)`;
- `study_ceiling_level() returns integer`; `study_units()` con `hsk_level between current_level and study_ceiling_level()`;
- `build_review_queue_mode(p_mode, p_deck_id, p_skill, p_limit, p_new_per_day integer default null)`: se borra la de 4 argumentos y el cupo nuevo es `coalesce(p_new_per_day, new_cards_per_day)` acotado a 1–100;
- usuarios existentes: `current_level = least(current_level, menor hsk_level de las palabras de su mazo por defecto)`.
- Todo con `security definer`, `search_path = public` y `grant execute … to authenticated`.

- [x] Prueba SQL (falla antes de migrar), con `begin … rollback` y usuarios de prueba como `learn_new_word_frontier.sql`:
  1. `level_mastery(array[1])` cuenta asentadas (estabilidad ≥ 21 o suspendida), introducidas y gramática vista;
  2. usuario con `current_level = 3` y mazo de HSK 3: `active_unit()` es de HSK 3;
  3. usuario en 1 con mazos de HSK 1 y 2: el camino pasa de 1.x a 2.x;
  4. `promote_level(1)` dos veces: la segunda devuelve `promoted = false` y el nivel queda en 2, con un solo mazo de HSK 2;
  5. `add_level_deck(2)` antes de subir y `promote_level(1)` después: un solo mazo de HSK 2;
  6. `build_review_queue_mode('learn', …, p_new_per_day => 25)` sirve más de 10 nuevas con `new_cards_per_day = 10`.
- [x] Escribir la migración; aplicarla con `psql` y registrarla en `schema_migrations`.
- [x] `psql … -v ON_ERROR_STOP=1 -f supabase/tests/level_path.sql` sin errores; repetir `learn_new_word_frontier.sql` y `daily_plan.sql` para ver que no se rompe nada.
- [x] Commit `feat(camino): unidades desde el nivel actual, subida atómica y mazo por nivel`.

### Tarea 4: datos de nivel y Hoy

**Ficheros:** Crear `packages/data/src/repositories/level.ts` y `level.test.ts`; modificar `settings.ts` (+ test), `today.ts` (+ test), `flashcards.ts` (+ test), `factory.ts`, `database.types.ts`, `readings.ts` (`rankable` con `hsk_level`).

**Produce:**
```ts
getLevelMastery(levels: number[], client): Promise<LevelMastery[]>
addLevelDeck(level: number, client): Promise<{ deck_id: string; created: boolean }>
promoteIfReady(settings, client): Promise<{ promoted: boolean; current_level: number }>
resolveNewPerDay(client): Promise<number | null> // ritmo de examen o null
acknowledgeLevelUp(client): Promise<void>
setCurrentLevel(level: number, client): Promise<void> // ajustes + addLevelDeck
getLevelOverview(client): Promise<LevelOverview>
interface LevelOverview { current_level; mastery: LevelMastery; status: LevelUpStatus; next_level: number | null; next_deck_added: boolean; exam: (ExamReadiness & { exam_date: string | null }) | null; pace: ExamPace | null }
```
`factory.level = { getOverview, addLevelDeck, acknowledgeLevelUp, setCurrentLevel }`. `getSettings()` gana `level_up_pending: boolean`. `getToday()` gana `level_up: { from: number; to: number } | null` y el plan recibe `pace`.

- [x] Tests (fallan): `promoteIfReady sube y devuelve el nivel nuevo`; `no sube si el siguiente nivel no tiene palabras`; `si level_mastery falla no sube y no lanza`; `getToday con subida planifica con el nivel nuevo y devuelve level_up`; `getToday con level_up_pending devuelve level_up`; `getToday con examen de nivel superior pasa p_new_per_day a la cola`; `buildQueue learn de reconocimiento pasa p_new_per_day cuando hay ritmo, y no lo pasa sin él`; `getLevelOverview: estado, examen y mazo siguiente`; `setCurrentLevel guarda y añade el mazo`.
- [x] Implementar.
- [x] `npx vitest run packages/data` en verde.
- [x] Commit `feat(nivel): Hoy sube de nivel, añade el mazo y acelera con examen`.

### Tarea 5: diagnóstico multinivel en el onboarding

**Ficheros:** Modificar `apps/mobile/src/onboarding/DiagnosticStep.tsx`, `placement.ts` (+ test), `OnboardingFlow.tsx` (+ test), `apps/mobile/src/screens/DiagnosticScreen.tsx` (+ test).

**Produce:** `DIAGNOSTIC_LEVELS = OFFERED_LEVELS`; `DiagnosticStep` pide a `getWords({ level, page, page_size: 1 })` las palabras de `diagnosticPositions(total, 6)` de cada nivel y avanza con `nextDiagnosticLevel`; `onDone(results, words)` igual que antes. `placement.placeFromDiagnostic(answers, levelOf)` delega en el del dominio y devuelve `OfferedLevel`.

- [x] Tests (fallan): `placement: 5/6 de HSK 1 y 5/6 de HSK 2 → 3`; flujo: `ya sé algo y lo reconoce todo: diagnóstico de 18 palabras y plan de HSK 3`; `falla HSK 1: el diagnóstico acaba en 6 palabras y ubica en HSK 1`; `el paso dice «Palabra N de M» con M del nivel en curso` (o el texto que ya tenga, ajustado).
- [x] Implementar.
- [x] `cd apps/mobile && npx jest src/onboarding src/screens/DiagnosticScreen` en verde.
- [x] Commit `feat(onboarding): diagnóstico adaptativo de HSK 1 a 3`.

### Tarea 6: Hoy avisa de la subida y del ritmo; expresión del nivel actual

**Ficheros:** Modificar `apps/mobile/src/screens/TodayScreen.tsx` (+ test), `ExpressionSessionScreen.tsx` (+ test).

- [x] Tests (fallan): `con level_up muestra «Has subido a HSK 2» y «Entendido» llama a acknowledgeLevelUp y lo oculta`; `con pace en palabras nuevas dice «Ritmo de examen: 25 al día para llegar a HSK 3 el 19 de diciembre de 2026.»`; `sin llegar dice el máximo`; expresión: `con current_level 2 propone la tarea de HSK 2 antes que la de HSK 1`.
- [x] Implementar. Texto del aviso: título «Has subido a HSK 2», cuerpo «Has asentado el 80 % de las palabras de HSK 1 y has visto toda su gramática. Ya tienes el mazo de HSK 2: las palabras nuevas salen de ahí.»
- [x] `cd apps/mobile && npx jest src/screens/TodayScreen src/screens/ExpressionSessionScreen` en verde.
- [x] Commit `feat(hoy): aviso de subida de nivel y ritmo de examen`.

### Tarea 7: Progreso por nivel y nivel en Tú

**Ficheros:** Crear `apps/mobile/src/level/LevelProgressCard.tsx` y `.test.tsx`; modificar `ProgressScreen.tsx` (una línea encima de `ExamReadinessCard`), `YouScreen.tsx` (+ test).

- [x] Tests (fallan): tarjeta: `«Tu nivel: HSK 1», «Palabras asentadas: 120 de 300», «Gramática vista: 20 de 49»`; `«Para pasar a HSK 2 te faltan 120 palabras asentadas y 29 puntos de gramática»`; `en el último nivel dice «Has llegado al último nivel disponible»`; `con examen: «Examen de HSK 3 · 19 de diciembre de 2026: preparado al 25 %»`; `«Añadir ya el mazo de HSK 2» llama a addLevelDeck(2) y pasa a «Ya tienes el mazo de HSK 2»`; `con el mazo ya añadido no ofrece el botón`. Tú: `«Nivel actual» ofrece 1, 2 y 3 y al cambiar llama a setCurrentLevel`.
- [x] Implementar.
- [x] `cd apps/mobile && npx jest src/level src/screens/ProgressScreen src/screens/YouScreen` en verde.
- [x] Commit `feat(progreso): tu nivel, lo que falta para el siguiente y la preparación del examen`.

### Tarea 8: verificación

- [x] `npm test` en la raíz (exit 0, o fallos ajenos anotados con su causa).
- [x] Simulador iPhone 18 Pro (`0D14C0F9-E956-491A-BFDC-05897D2396A6`) contra el Supabase local:
  - **subida:** cuenta de prueba en HSK 1 con datos sembrados por SQL (80 % de HSK 1 asentado y la gramática vista) → Hoy enseña «Has subido a HSK 2», la etiqueta «HSK 2», la unidad activa de HSK 2 y el mazo de HSK 2; Progreso enseña HSK 2;
  - **diagnóstico:** cuenta nueva, «Ya sé algo», reconoce todo → «Empiezas en HSK 3», Hoy con unidad de HSK 3;
  - capturas en `docs/plan-16-camino-por-niveles/`.
- [x] Anotar el resultado en este plan y en la carpeta de notas; commit `docs(plan-16): …`.

## Resultado (27-nov-2026)

Commits del plan, en `master` y sin push: `a871d7a` (plan), `8f0ba14` y `c8edb5a` (reglas de nivel en el dominio), `65f5df6` (plan diario del nivel actual y ritmo de examen), `3606a36` (migración del camino), `0fdcf52` (datos: subida, mazo y ritmo en Hoy y en la cola), `5ac58ed` (diagnóstico adaptativo), `9fe7248` (aviso de subida y ritmo en Hoy), `5d0ac8e` (Progreso por nivel y nivel 1–3 en Tú), `9f76e16` (superficie de la factory) y el de este cierre.

Migración nueva: `supabase/migrations/2026112701_level_path.sql`, aplicada al Supabase local con `psql` y registrada en `schema_migrations`, sin `db reset`. En la base local no cambió el nivel de ningún usuario existente.

### Desviaciones (decididas sin preguntar)

- `examReadiness` ya existía (preparación del simulacro): las reglas de nivel usan `levelExamReadiness`.
- `promoteIfReady(currentLevel, masteries, client)` en vez de `(settings, client)`: `getToday` ya tiene los recuentos.
- La expresión por nivel ya la había hecho el Plan 19 (`a28062b`, `orderCommunicativeTasks`): no se tocó.
- En Tú las opciones siguen siendo «1 · 2 · 3», porque el héroe de Tú ya dice «HSK N».
- El texto del umbral no dice «21 días»: ese número vive en SQL (`unit_completion_stability_days`), no en el dominio.

### Tests

- `npm test` en la raíz sale con 0 con el árbol de las 0:40, que incluye los commits de los planes 18, 19 y 20: vitest 1032/1032, jest 617/617 y los tres typecheck en verde. El pgTAP sale como SKIP porque no hay `SUPABASE_TEST_DATABASE_URL`.
- Prueba SQL nueva `supabase/tests/level_path.sql`, en verde contra el Supabase local, y añadida a `scripts/run-supabase-tests.js`. `daily_plan.sql` sigue en verde.
- Ajeno: `supabase/tests/learn_new_word_frontier.sql` ya fallaba en el paso 3 («recuerdo: 0 nuevas») con las funciones antiguas restauradas en una transacción; no está en `run-supabase-tests.js`.
- A mitad del plan, `typecheck @hanyu/mobile` falló por `src/exam/*`, que eran cambios en curso del Plan 18. Al cerrar ya pasa.

### Simulador (iPhone 18 Pro, Supabase local)

Capturas en `docs/plan-16-camino-por-niveles/`:
- `00`: la cuenta del Plan 15 en HSK 3 tiene ya una unidad activa de HSK 3 (方位名词, 0/9), no la de HSK 1 que vio el Plan 15.
- **Subida** (cuenta sembrada por SQL en HSK 1 con 250/300 palabras asentadas y 49/49 puntos de gramática estudiados):
  - `01`: al abrir Hoy, «Has subido a HSK 2» y la etiqueta «HSK 2»;
  - en la base, `current_level = 2`, `level_up_pending = true`, mazo «HSK 2» de plantilla, unidad activa 后缀 de HSK 2 y las 10 palabras nuevas de HSK 2;
  - `02`: «Entendido» lo oculta y deja `level_up_pending = false`;
  - `03`: Tú ofrece el nivel 1–3;
  - `04`: Progreso dice «Tu nivel: HSK 2», 0 de 203 palabras y lo que falta para HSK 3;
  - `05`: «Añadir ya el mazo de HSK 3» añade el mazo y pasa a «Ya tienes el mazo de HSK 3».
- **Diagnóstico** (cuenta nueva, «Ya sé algo», todo «Ya la sé»):
  - `06`/`07`: seis palabras de HSK 1, de HSK 2 y de HSK 3;
  - `08`: «Empiezas en HSK 3»;
  - `09`: Hoy en HSK 3, con la unidad 方位名词 de HSK 3 y las nuevas de HSK 3. En la base, mazo «HSK 3» y 18 palabras suspendidas en reconocimiento (6 por nivel).
- Las cuentas de prueba están en `supabase/seed-test-user.md`, que git ignora.

### Pendiente o visto de paso

- El ritmo de examen no se probó en el simulador; lo cubren tests de dominio, datos y app.
- Al subir con el 80 %, las palabras del nivel anterior que nunca se introdujeron ya no salen como nuevas. Las introducidas siguen en repaso.
- Visto en el simulador, ajeno a este plan: la lectura «con ayuda» puede proponer una lectura que se conoce al 100 % si cuenta como familiares las palabras de hoy (`closestWithHelp`).
- `LEVEL_NEARLY_COMPLETE_RATIO` (prueba de nivel al 90 % de unidades) y el umbral de subida (80 % de palabras) son independientes: puede subirse antes de que Hoy ofrezca la prueba de nivel.

## Anexo: «Tu objetivo» en Tú (27-nov-2026, a petición de la sesión principal)

Commits `55bde1e` (la sección en Tú) y `78ae056` (test de que Hoy recarga al volver de Tú).

La sección «Tu objetivo» de Tú tiene:
- **Nivel actual** (1–3): pide confirmación y explica qué pasa con los mazos.
  - Al subir: «Si no tienes el mazo de HSK N, se añade; tus otros mazos siguen activos y sus repasos continúan».
  - Al bajar: «No se borra nada…». Avisa también de que Hoy te volverá a subir si ya tienes asentado ese nivel.
- **Objetivo:** aprender o examen HSK.
  - Al pasar a examen, el nivel del examen empieza siendo el actual.
  - Al volver a aprender con fecha, pide confirmación y quita el nivel y la fecha del examen.
- **Nivel del examen y fecha:** sólo con objetivo examen. «Quitar la fecha» deja el examen sin fecha.
- Tú recarga los ajustes al recibir el foco, y Hoy ya recargaba el plan al volver (`useFocusEffect`). Ahora hay un test que lo fija.

Simulador, con la cuenta «diagnostico» en HSK 3:
- `10`/`11`: Hoy sin simulacro y Tú en «Aprender».
- `12`/`13`: «Examen HSK», HSK 3 y fecha 2026-12-19. En la base, `goal=exam`, `exam_level=3` y `exam_date=2026-12-19`.
- `14`: Hoy enseña «Simulacro · Tu examen de HSK 3: 19 de diciembre de 2026».
- `15`/`16`: «Aprender» pide «¿Dejar de preparar el examen?». Tras «Dejar el examen», en la base `goal=learn` y sin nivel ni fecha de examen.
- `17`: Hoy otra vez sin simulacro.

