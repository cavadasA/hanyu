# Plan 19 — Tareas comunicativas y ejercicios de HSK 1, 2 y 3: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> En este repositorio se ejecuta en directo, sin subagentes, en `master` y sin worktree.

**Goal:** que la cola de expresión tenga tareas comunicativas del nivel actual del usuario en HSK 1, 2 y 3, y que cada unidad con palabras tenga al menos un ejercicio propio, para que Hoy casi nunca diga «repaso general».

**Architecture:** todo es contenido validado en la build más un cambio pequeño de orden en la cola:
- las tareas nuevas son ficheros `server/db/seeds/communicative/{1,3}-NN.json` que pasan `validateCommunicativeTask` contra su `hsk_level` (Plan 17);
- un orden puro en `packages/domain/src/expression/order-tasks.ts` pone primero las tareas del nivel actual y después las de niveles inferiores, y la pantalla de expresión lo usa en vez de barajar todo lo ≤ nivel;
- los ejercicios nuevos son ficheros `server/db/seeds/exercises/l{n}-<tipo>-NN.json` con `unit_code` de la unidad que cubren y `target_word_id` de una palabra de esa unidad y de su nivel;
- el informe `coverage:levels` cuenta una unidad como cubierta con la misma regla que la RPC `start_exercise_session` (`2026112613_exercise_session_review_fallback.sql`): ejercicio del mismo nivel y con su `unit_code`, o con `target_word_id` entre las palabras de la unidad.

**Tech Stack:** Node ESM, TypeScript sin dependencias en `packages/domain`, vitest, Expo/jest en la app.

**Spec:** `docs/PLAN_MAESTRO_MULTINIVEL.md`, sección «Plan 19»; `docs/superpowers/plans/2026-11-26-plan-17-contenido-por-nivel.md`, «Lo que necesitan los planes 18–20».

## Global Constraints

- En `master`, sin worktree ni rama, sin push, sin subagentes.
- Commits en español con `git commit -m "..." -- <rutas>`, terminando en `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Nunca `git add -A`, `stash`, `checkout`, `reset` ni `rebase`.
- Corren a la vez el Plan 16 (`packages/domain` planner/progress, Hoy y Progreso), el 18 (`exam*`) y el 20 (`readings/`). No se tocan sus ficheros.
- `supabase/seed.sql` se genera con todo el corpus, también con lecturas sin commitear de otra sesión. Este plan no lo commitea: para el simulador inserta sólo sus filas en el Supabase local, sin `db reset`.
- Vocabulario dentro del nivel, sin excepciones en el validador. Si una frase no pasa, se cambia la frase.
- Sin dictados nuevos: necesitan audio, y el audio es de otro flujo.
- Repo público: ningún secreto.

## Punto de partida (27-nov)

`npm run coverage:levels`, con la regla actual (sólo `unit_code`, sin nivel):

| Nivel | Tareas | Unidades con ejercicio |
|---|---|---|
| HSK 1 | 0/16 | 7/23 |
| HSK 2 | 24/16 | 11/27 |
| HSK 3 | 0/16 | 9/25 |

Los códigos de unidad se repiten entre niveles (44 códigos, p. ej. `2.1.1` existe en los tres). Con la regla de la RPC faltan **15** unidades en HSK 1, **17** en HSK 2 y **20** en HSK 3: el informe actual cuenta como cubierta una unidad de HSK 1 por un ejercicio de HSK 2 con el mismo código, y no cuenta las cubiertas por `target_word_id`.

## Review Focus

1. **Una unidad de HSK 1 «cubierta» por un ejercicio de HSK 2 con el mismo código.** Se espera que siga en `missing`. Task 1.
2. **Una unidad cubierta sólo por `target_word_id`**, sin `unit_code` propio. Se espera que cuente como cubierta, como en la RPC. Task 1.
3. **Usuario en HSK 3 con tareas de 1, 2 y 3.** Se espera que la primera sea de HSK 3; nunca una de nivel superior al actual. Task 2.
4. **Usuario en HSK 3 sin tareas de HSK 3** (base sin sembrar). Se espera que reciba las de HSK 2, no una cola vacía. Task 2.
5. **Una tarea de HSK 1 que pide un marcador de HSK 2**, o una de HSK 3 con una palabra de HSK 4 inexistente. Se espera `grammar_above_level` / `model_answer_fails`. Lo cubre el validador del Plan 17; Tasks 3 y 4 sólo añaden contenido.

## File Structure

**Se crean:**
- `packages/domain/src/expression/order-tasks.ts` y `order-tasks.test.ts`.
- `server/db/seeds/communicative/1-01.json` … `1-16.json` y `3-01.json` … `3-16.json`.
- `server/db/seeds/exercises/l{1,2,3}-{fill-blank,multiple-choice,matching,reorder}-NN.json`, uno por unidad sin banco.

**Se modifican:**
- `scripts/level-coverage.js` y `scripts/level-coverage.test.js`: la regla de la RPC.
- `packages/domain/src/index.ts`: exporta `orderCommunicativeTasks`.
- `apps/mobile/src/screens/ExpressionSessionScreen.tsx` (y su test si hace falta): usa el orden nuevo.
- `scripts/build-communicative.test.js`: ≥ 16 tareas por nivel, cada tema y cada función al menos una vez en HSK 1 y 3.
- `scripts/build-exercises.test.js`: toda unidad con palabras tiene ejercicio propio.

---

### Task 1: El informe cuenta las unidades como la RPC

**Files:** `scripts/level-coverage.js`, `scripts/level-coverage.test.js`.

**Interfaces:** `levelCoverage()` para `exercises`: una unidad `{code, hsk_level, word_ids}` está cubierta si hay un ejercicio con `hsk_level === unit.hsk_level` y (`unit_code === unit.code` o `word_ids.includes(target_word_id)`).

- [ ] **Step 1: Tests que fallan** sobre un `seedDir` temporal: unidad HSK 1 `2.1.1` con palabras y un ejercicio HSK 2 `unit_code: '2.1.1'` → HSK 1 `exercises 0/1`, `missing: ['2.1.1']`; unidad HSK 1 `4.1` cubierta por `target_word_id` sin `unit_code` igual → cubierta.
- [ ] **Step 2:** `npx vitest run scripts/level-coverage.test.js` → FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** PASS; `npm run coverage:levels` da 15/17/20 unidades sin ejercicio.
- [ ] **Step 5:** commit `fix(corpus): la cobertura de ejercicios cuenta las unidades por nivel, como la sesión de ejercicios`.

### Task 2: La cola de expresión sirve primero el nivel actual

**Files:** `packages/domain/src/expression/order-tasks{,.test}.ts`, `packages/domain/src/index.ts`, `apps/mobile/src/screens/ExpressionSessionScreen.tsx`.

**Interfaces:** `orderCommunicativeTasks<T extends { hsk_level: number }>(tasks: T[], currentLevel: number, random?: () => number): T[]`:
- descarta las de nivel superior a `currentLevel`;
- primero las del nivel actual, después las de niveles inferiores de mayor a menor;
- baraja dentro de cada nivel con `random` (Fisher–Yates).

- [ ] **Step 1: Tests que fallan:** nivel 3 con tareas 1/2/3 → la primera es de nivel 3 y el orden de niveles es 3,3,2,2,1; nivel 3 sin tareas de 3 → empieza por las de 2; nivel 1 → nunca una de 2 o 3; con `random` fijo el orden es determinista.
- [ ] **Step 2:** `npx vitest run packages/domain/src/expression/order-tasks.test.ts` → FAIL.
- [ ] **Step 3:** implementar, exportar, y en la pantalla cambiar `shuffle(tasks)` por `orderCommunicativeTasks(tasks, settings.current_level)`.
- [ ] **Step 4:** vitest PASS; `npx jest ExpressionSessionScreen` y `npx tsc --noEmit` en la app PASS.
- [ ] **Step 5:** commit `feat(expresión): la tarea comunicativa sale del nivel actual, y si no hay, del anterior`.

### Task 3: 16 tareas comunicativas de HSK 1

**Files:** `server/db/seeds/communicative/1-01.json` … `1-16.json`, `scripts/build-communicative.test.js`.

Reparto: un tema del maestro cada una (9) + una por función comunicativa (6) + una segunda de «vida diaria». Marcadores sólo de HSK 1 (`是`, `有`, `吗`, `想`, `会`, `了`, `在…呢`, `很`, `也`, `请`, `吧`, `不/没`…). Respuestas modelo de 6–20 hanzi, longitudes 4–30. Mezcla de `write` y `speak` como en HSK 2.

- [ ] **Step 1: Test que falla** en `build-communicative.test.js`: para cada nivel del sílabo, ≥ 16 tareas y cada tema y cada función al menos una vez.
- [ ] **Step 2:** FAIL (HSK 1 y 3 con 0).
- [ ] **Step 3:** escribir las 16; `node scripts/build-communicative.js` sin problemas.
- [ ] **Step 4:** el test de HSK 1 pasa (el de HSK 3 sigue en rojo hasta la Task 4).
- [ ] **Step 5:** commit `content(expresión): 16 tareas comunicativas de HSK 1`.

### Task 4: 16 tareas comunicativas de HSK 3

**Files:** `server/db/seeds/communicative/3-01.json` … `3-16.json`.

Mismo reparto. Cada tarea pide al menos un marcador de un punto de **HSK 3** (`把`, `被`, `如果…就`, `虽然…可是`, `不但…而且`, `为了`, `越来越`, `比较`, `一边`, `先…再…然后`, `应该`, `只要…就`…). Respuestas de 15–35 hanzi.

- [ ] **Step 1–4:** escribir, `node scripts/build-communicative.js` → 56 tareas, 0 problemas; `npx vitest run scripts/build-communicative.test.js` PASS.
- [ ] **Step 5:** commit `content(expresión): 16 tareas comunicativas de HSK 3`.

### Task 5: Un ejercicio por unidad sin banco, en HSK 1, 2 y 3

**Files:** `server/db/seeds/exercises/l{1,2,3}-*-NN.json`, `scripts/build-exercises.test.js`.

Cada ejercicio: `unit_code` de la unidad, `target_word_id` de una palabra de la unidad y de su nivel, tipo `fill_blank`, `multiple_choice`, `matching` o `reorder`, explicación en español que explica (no glosa), todo el chino dentro del nivel.

- [ ] **Step 1: Test que falla** en `build-exercises.test.js`: `levelCoverage()` no tiene ninguna fila `exercises` con `missing` no vacío.
- [ ] **Step 2:** FAIL con 52 unidades.
- [ ] **Step 3:** escribir un bloque por nivel (HSK 1, HSK 2, HSK 3), cada uno con `node scripts/build-exercises.js` sin problemas y su commit `content(ejercicios): banco propio para las N unidades de HSK n que no lo tenían`.
- [ ] **Step 4:** PASS.

### Task 6: Verificación y cierre

- [ ] `npm test` en la raíz → exit 0, o fallos ajenos documentados.
- [ ] `npm run coverage:levels`: tareas y ejercicios completos en los tres niveles.
- [ ] Supabase local: insertar sólo las filas nuevas de `communicative_task` y `generated_exercises` (generadas con las funciones de `build-supabase-seed.js`), sin `db reset`.
- [ ] Simulador iPhone 18 Pro (`0D14C0F9-E956-491A-BFDC-05897D2396A6`): una tarea de HSK 1, una de HSK 3 y una unidad que antes era «repaso general», con capturas en `docs/screenshots/plan-19/`.
- [ ] Sección «Resultado» en este plan. Commit `docs(plan 19): resultado`.

## Resultado (27-nov)

**Commits:**

| Commit | Qué |
|---|---|
| `ab22a80` | Este plan |
| `a28062b` | `orderCommunicativeTasks`: la cola de expresión sirve el nivel actual, luego los inferiores |
| `16973ac` | 16 tareas comunicativas de HSK 1 y el test de ≥ 16 por nivel con todos los temas y funciones |
| `f997ccc` | 17 tareas comunicativas de HSK 3, todas con un marcador de gramática de HSK 3 |
| `45c37b6` | Banco para las 15 unidades de HSK 1 sin ejercicios, `scripts/lib/unit-exercises.js` y su test |
| `83361dd` | Banco para las 17 unidades de HSK 2 |
| `8955b43` | Banco para las 20 unidades de HSK 3 |
| `c231fbc` | Ejercicio con `unit_code` para la 2.9.3 de HSK 1, que sólo estaba cubierta por palabra |
| `763c478` | `levelCoverage` con la regla de la sesión; tareas y ejercicios pasan a `STRICT` |
| `c75da2e` | El test del seed compara con el catálogo, sin las cifras fijas 24 y 90 |

**Cambio de orden respecto al plan.** La Task 1 (`level-coverage.js`) se hizo al final: el Plan 20 tenía ese fichero sin commitear. Mientras tanto la regla vivió en `scripts/lib/unit-exercises.js`, que ahora usan el informe y el test del banco.

**Cobertura** (`npm run coverage:levels`, estrictas: lecturas, tareas y ejercicios):

| Nivel | Tareas comunicativas | Unidades con ejercicio propio |
|---|---|---|
| HSK 1 | 16/16 | 23/23 |
| HSK 2 | 24/16 | 27/27 |
| HSK 3 | 17/16 | 25/25 |

El banco pasa de 90 a 143 ejercicios: 53 nuevos, de rellenar hueco, elegir, emparejar y ordenar, todos con vocabulario dentro de su nivel y sin excepciones en el validador. No hay dictados nuevos, porque necesitan audio.

**Simulador** (iPhone 18 Pro, Supabase local; capturas en `docs/screenshots/plan-19/`):
- Sólo se insertaron en la base local las filas de `communicative_task` y `generated_exercises`, con las mismas sentencias del seed y sin `db reset`.
- Con la cuenta de prueba en HSK 3, Expresión sirve la tarea `3-13` («cuidar del gato», pide `把`): `01-tarea-hsk3.png`.
- Con la misma cuenta bajada a HSK 1, sirve la `1-14` («esta tarde no puedo», pide `会/能/可以/想/要`): `02-tarea-hsk1.png`. Después se le devolvió el nivel 3.
- La unidad activa de HSK 1, la 2.1.1 (方位名词), antes caía en «repaso general» y ahora tiene ejercicio propio: `03-unidad-con-ejercicio-propio.png`, `04-ejercicio-nuevo-corregido.png`. Hoy, en HSK 1: `05-hoy-hsk1.png`.
- El simulador no deja pegar texto chino, así que no se envió ninguna respuesta. Que la respuesta modelo pasa las reglas lo comprueba la build.

**Pendientes vistos al verificar (fuera de este plan):**
- `ExercisesScreen`: con pista y respuesta correcta muestra a la vez «Correcto con ayuda» y «No es la respuesta correcta.». El diagnóstico se pinta con `!result.correct` y debería exigir también `!result.answer_correct`.
- `ExercisesScreen`: «1 ejercicios» en singular.
- Las unidades que este plan ha cubierto tienen un solo ejercicio, así que su sesión es de 1/1. El objetivo del Plan 17 era «al menos uno»; para que la sesión tenga sentido harían falta 4–6 por unidad.

**`npm test` (27-nov, 00:30):** exit 1, por fallos ajenos a este plan.
- En el árbol compartido fallan los typechecks de `@hanyu/domain` y `@hanyu/mobile` y siete ficheros de vitest del simulacro: `build-exam`, `synthesize-exam`, `exam-audio`, `media-owners-exam`, `build-media` y `exam/timeline`. Es el trabajo del Plan 18 sin commitear en `packages/domain/src/exam/*` y `scripts/lib/exam.js`.
- `packages/data/src/factory.test.ts` falla también en `HEAD`, desde `0fdcf52` (Plan 16): la factoría tiene 17 repositorios y el test espera 16. Se ha avisado a esa sesión.
- Sobre una exportación limpia de `HEAD` pasan todos los tests de este plan: tareas, banco, cobertura, seed y `order-tasks`. Fallan además los tests que leen `data/`, que está en `.gitignore` y no viaja en la exportación.
- El jest de la app pasa entero: 602/602.

**Actualización (27-nov, tras `9f76e16` y `e4b7678`):**
- vitest pasa entero: 107/107 ficheros y 1032/1032 tests.
- El Plan 16 arregló `factory.test.ts`, y el Plan 18 ya ha commiteado el simulacro.
- Sólo falla 1 de los 619 tests de jest, en `ProgressScreen.test.tsx`, que otra sesión tiene sin commitear: `finished_at` llega sin definir a `analytics/exam.ts`.
