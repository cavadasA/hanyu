# Plan 17 — Contenido parametrizado por nivel: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> En este repositorio se ejecuta en directo con superpowers:executing-plans, sin subagentes, en `master` y sin worktree.

**Goal:** que ningún validador del corpus tenga el HSK 2 escrito en el código, que cada pieza declare su nivel y la build falle si no lo hace, y que un informe diga qué contenido falta en cada nivel.

**Architecture:** el nivel deja de ser una constante (`MAX_LEVEL = 2`, `?? 2`, `[1, 2, 3]`) y pasa a ser un dato de la pieza: la forma del simulacro lo hereda de su carpeta `exam/hsk<n>/`, las lecturas lo toman de su serie y las tareas y los ejercicios de su `hsk_level`. Los niveles válidos son los del sílabo presente en el repositorio (`hsk<n>-words.json`), así que un HSK 4 futuro es sólo contenido. La cobertura mínima por nivel es un informe que no rompe `npm test`; el Plan 20 lo vuelve estricto.

**Tech Stack:** Node ESM (scripts de build), TypeScript sin dependencias en `packages/domain`, vitest.

**Spec:** `docs/PLAN_MAESTRO_MULTINIVEL.md`, sección «Plan 17».

## Global Constraints

- En `master`, sin worktree ni rama, sin push, sin subagentes.
- Commits en español con `git commit -m "..." -- <rutas>`, terminando en `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Nunca `git add -A`, `stash`, `checkout`, `reset` ni `rebase`: la carpeta la comparte la sesión del Plan 15.
- No tocar `apps/mobile`, `packages/data` ni `supabase/migrations` (Plan 15 y Plan 16).
- Un validador con excepciones no es un validador: si una regla rompe contenido, se corrige el contenido.
- Cifras de cobertura de partida: lecturas HSK 1 ≥ 30, HSK 2 ≥ 48, HSK 3 ≥ 40; tareas comunicativas ≥ 16 por nivel; ejercicios: al menos uno por unidad con palabras; simulacro: 3 formas por nivel.
- Repo público: ningún secreto.

## Review Focus

1. **Una serie de lecturas sin `hsk_level`.** Hoy nueve series de HSK 2 viven del `?? 2`. Se espera `series_level_missing`, no que se asuma HSK 2. Lo cubre la Task 2.
2. **Una lectura cuyo `hsk_level` no coincide con el de su serie.** Hoy sale como `series_unknown`, un mensaje engañoso. Se espera `level_mismatch` y que el vocabulario se valide contra el nivel de la serie. Task 2.
3. **Una forma del simulacro de un nivel sin estructura propia**, por ejemplo `exam/hsk1/A` mientras `exam-structure.json` es la de HSK 2. Se espera `structure_level_mismatch`, no validarla con la forma del HSK 2. Task 1.
4. **Una carpeta mal nombrada bajo `exam/`**, como `exam/hsk-1/` o `exam/HSK3/`. Se espera que la build falle, no que la carpeta se ignore en silencio. Task 1.
5. **Una lectura de un nivel sin longitudes definidas**, por ejemplo HSK 4. Se espera `invalid_level`, no las longitudes de HSK 2 por defecto. Task 2.

---

## Sílabo: verificación (paso 1 del encargo)

**Fuente.** El Plan 1B (`docs/superpowers/plans/2026-09-02-plan-1b-silabo-oficial.md`) importó el sílabo **oficial 2025**, el «新版HSK考试大纲（词汇、汉字、语法）». Es el que se publicó en noviembre de 2025 y entra en vigor para los exámenes de 2026.

- El PDF oficial está en `hsk.cn-bj.ufileos.com`.
- La transcripción legible por máquina es `krmanik/HSK-3.0`, carpeta `New HSK (2025)`.
- `data/sources.json` fija cada fichero con su SHA-256. Hoy (26-nov) las sumas de `data/` coinciden con las fijadas.

**Cifras oficiales**, según fuentes públicas que resumen el sílabo 2025:
- **Palabras:** 300, 500 y 1000 acumuladas. Por nivel: 300, 200 y 500.
- **Caracteres de reconocimiento:** 246, 125 y 284, que suman 246, 371 y 655 acumulados.
- **Caracteres de escritura:** 100 hasta HSK 2 y 150 más en HSK 3.

| Pieza | Oficial 2025 | Transcripción (filas) | Corpus del repo |
|---|---|---|---|
| Palabras HSK 1 | 300 | 300 | 300 |
| Palabras HSK 2 | 200 | 204 | 203 |
| Palabras HSK 3 | 500 | 507 | 506 |
| Caracteres 1 / 2 / 3 | 246 / 125 / 284 | 246 / 125 / 284 | 246 / 125 / 284 |
| Escritura ≤ HSK 2 / HSK 3 | 100 / 150 | — | 100 (95 + 5) / 150 |
| Gramática con contenido 1 / 2 / 3 | — | 143 / 165 / 176 líneas | 49 / 59 / 57 puntos |

**Las diferencias en palabras no son de contenido:**
- **Filas y palabras no son lo mismo.** La lista oficial numera acepciones como filas distintas (`花1` y `花2` en HSK 2), y por eso la transcripción da 204 y 507 filas para unos objetivos nominales de 200 y 500.
- **Dos filas repetidas.** La transcripción repite dos filas sin número de acepción: `过` en HSK 2 y `得` en HSK 3.
  - `dedupeOfficialTerms` las fusiona en una entrada, y `scripts/lib/official-terms.test.js` lo fija.
  - El corpus sólo tiene `过 guò` (verbo) y `得 děi` («tener que»). Si el PDF lista dos acepciones, faltarían `过 guo` (partícula aspectual, que ya enseña la gramática de HSK 2) y `得 dé` («obtener»).
  - Confirmarlo exige abrir el PDF oficial de 3,7 MB, y esta sesión no lo ha descargado.
- **La sospecha del plan maestro no se confirma.** Las cifras 300/203/506 no son las del corpus comunitario ni las de la norma de 2021 (500/772/973): son las del sílabo oficial 2025.

**Decisión:** no se reimporta nada. El sílabo vigente ya está importado y versionado, y ninguna pieza de contenido cambia de nivel.

**Pendiente para el usuario:** confirmar en el PDF oficial qué son las dos filas repetidas. Si son acepciones distintas, añadirlas cuesta dos entradas y sus glosas en `sense-overrides.json`, el mecanismo editorial del Plan 1B, sin tocar el resto del corpus.

**Dato aparte, encontrado al verificar:** tres entradas de HSK 3 (`点`, `才`, `该`, las que repiten forma de un nivel inferior con otra acepción) no tienen `meaning_es`. No es de este plan; se anota para el Plan 20.

## File Structure

**Se crean:**
- `scripts/lib/corpus-levels.js`: `syllabusLevels()` y `levelDeclarationIssues()`, el contrato de que toda pieza declara su nivel.
- `scripts/corpus-levels.test.js`
- `scripts/level-coverage.js`: los objetivos de cobertura por nivel y el informe.
- `scripts/level-coverage.test.js`

**Se modifican:**
- `packages/domain/src/exam/types.ts`, `validate.ts` y `validate.test.ts`: el nivel sale de la forma.
- `scripts/lib/exam.js`, `scripts/build-exam.js` y `scripts/build-exam.test.js`: todas las carpetas `hsk<n>`, la escritura hasta el nivel de la forma, y `hsk_level` en la salida.
- `scripts/build-supabase-seed.js` y `scripts/build-supabase-seed-exam.test.js`: leen `hsk_level`.
- `server/db/seeds/exam-forms.json`: se regenera.
- `packages/domain/src/reading/series.ts`, `series.test.ts`, `validate.ts` y `validate.test.ts`.
- `scripts/build-readings.js` y `scripts/build-readings.test.js`.
- `server/db/seeds/reading-series.json`: `hsk_level: 2` en las nueve series que no lo tienen.
- `packages/domain/src/expression/validate-task.ts` y su test: los niveles válidos salen del diccionario.
- `packages/domain/src/exercises/validate.ts` y su test: `invalid_level`.
- `package.json`: script `coverage:levels`.
- `docs/PLAN_MAESTRO_MULTINIVEL.md`: el resultado del sílabo.

---

### Task 1: Simulacro validado contra el nivel de su forma

**Files:** `packages/domain/src/exam/{types,validate,validate.test}.ts`, `scripts/lib/exam.js`, `scripts/build-exam.js`, `scripts/build-exam.test.js`, `scripts/build-supabase-seed.js`, `scripts/build-supabase-seed-exam.test.js`, `server/db/seeds/exam-forms.json`.

**Interfaces:**
- Produce `ExamForm.level: number` (antes el literal `2`).
- Produce `validateExamGroup(group: ExamGroup, ctx: ExamValidationContext, level: number): ExamIssue[]`.
- Produce un nuevo `ExamIssueKind`, `'structure_level_mismatch'`.
- Produce `listExamLevels(dir = examDir): number[]` en `scripts/lib/exam.js`, que lanza un `Error` si alguna entrada de `exam/` no es `hsk<n>/` o `hsk<n>` con n entero positivo.
- `buildExam({ levels = listExamLevels(examDir), … })` construye todas las formas de todos los niveles. La escritura admitida es `handwriting && hsk_level <= level`.
- Cada objeto de `exam-forms.json` pasa a ser `{ hsk_level, code, content, timeline, media }`. `content.level` no cambia, porque lo sirve la RPC.

- [ ] **Step 1: Tests que fallan.** En `validate.test.ts`:
  - `validateExamGroup(l3, ctx, 2)` sigue dando `word_above_level` con `经验 (HSK 3)`;
  - `validateExamGroup(l3, ctx, 3)` no da ningún `word_above_level`;
  - `validateExamForm({ ...form(), level: 3 }, ctx)` con `structure.hsk_level = 2` contiene `{ kind: 'structure_level_mismatch', detail: 'forma HSK 3, estructura HSK 2' }`.

  En `build-exam.test.js`:
  - `listExamLevels(tmp)` con las carpetas `hsk2` y `hsk3` → `[2, 3]`;
  - con `hsk-1` → lanza un error que contiene `hsk-1`;
  - las formas del repositorio declaran `hsk_level: 2` y no `level`.

  En `build-supabase-seed-exam.test.js`, la entrada usa `hsk_level: 2`.
- [ ] **Step 2:** `npx vitest run packages/domain/src/exam scripts/build-exam.test.js scripts/build-supabase-seed-exam.test.js` → FAIL.
- [ ] **Step 3: Implementar.**
  - Quitar `MAX_LEVEL`. `vocabularyChecker(ctx, level)` pasa `level` a `vocabularyFindings`.
  - `validateExamForm` pasa `form.level` a cada grupo, y añade `structure_level_mismatch` si `form.level !== ctx.structure.hsk_level`.
  - Cambiar el comentario de `dictionary`: «se admite hasta el nivel de la forma».
  - `buildSupabaseSeed` lee `form.hsk_level`.
- [ ] **Step 4:** `node scripts/build-exam.js` regenera `exam-forms.json`. `node scripts/build-supabase-seed.js` debe dejar `supabase/seed.sql` sin diff. Volver a ejecutar los tests → PASS.
- [ ] **Step 5:** commit `feat(simulacro): cada forma se valida contra su propio nivel, sin MAX_LEVEL`.

### Task 2: Lecturas validadas contra el nivel de su serie

**Files:** `packages/domain/src/reading/{series,series.test,validate,validate.test}.ts`, `scripts/build-readings.js`, `scripts/build-readings.test.js`, `server/db/seeds/reading-series.json`.

**Interfaces:**
- Produce `SeriesDeclaration.hsk_level: number`, obligatorio.
- Produce los nuevos `CatalogIssueKind` `'series_level_missing'` (con detalle el código de la serie) y `'level_mismatch'` (con detalle `<slug>: lectura HSK a, serie HSK b`).
- Produce `validateSeriesLevels(readings: CatalogReading[], series: SeriesDeclaration[], levels: number[]): CatalogIssue[]`. Una serie cuyo `hsk_level` no es entero o no está en `levels` → `series_level_missing`.
- Produce un nuevo `ReadingIssueKind`, `'invalid_level'`, cuando `LENGTH` no tiene el nivel de la lectura. Sin `?? LENGTH[2]`.
- En `build-readings.js`:
  - `validateCatalogStructure` ejecuta `validateSeriesLevels` sobre todo el catálogo antes del reparto por nivel;
  - `validateCatalog` usa `max_level = nivel de la serie` (el de la lectura sólo si la serie no existe, caso que la estructura ya da por error);
  - `levelOf` deja de existir.
- `syllabusLevels()` sale de la Task 4. Hasta entonces, `levels` se calcula en `build-readings.js` con los `hsk<n>-words.json` presentes. La Task 4 lo mueve a `scripts/lib/corpus-levels.js`.

- [ ] **Step 1: Tests que fallan.**
  - `validateSeriesLevels` con una serie sin `hsk_level` → `series_level_missing`.
  - Una lectura `hsk_level: 1` en una serie de nivel 2 → `level_mismatch`.
  - Todo coherente → `[]`.
  - `validateReading` con `hsk_level: 4` → contiene `invalid_level`.
  - En `build-readings.test.js`: el `reading-series.json` del repositorio no tiene ninguna serie sin `hsk_level`, y `validateCatalogStructure()` da `[]`.
- [ ] **Step 2:** `npx vitest run packages/domain/src/reading scripts/build-readings.test.js` → FAIL.
- [ ] **Step 3: Implementar.**
  - Añadir `"hsk_level": 2` a las nueve series de HSK 2: `casa`, `escuela`, `oficina`, `fiesta`, `viaje`, `tienda`, `salud`, `ocio` y `vecinos`.
  - Cambiar el `?? 2` de `build-readings.test.js` por `=== 2`.
- [ ] **Step 4:** tests → PASS. `node scripts/build-readings.js` → sin problemas.
- [ ] **Step 5:** commit `feat(lecturas): cada lectura se valida contra el nivel de su serie, y toda serie lo declara`.

### Task 3: Tareas comunicativas y ejercicios, con niveles que salen del sílabo

**Files:** `packages/domain/src/expression/validate-task{,.test}.ts`, `packages/domain/src/exercises/validate{,.test}.ts`.

**Interfaces:**
- `validateCommunicativeTask`:
  - `invalid_level` si `task.hsk_level` no es entero o ningún `ctx.dictionary` tiene ese nivel (sin `[1, 2, 3]`);
  - el slug pasa a `^(\d+)-\d{2}-…` y su prefijo debe ser `task.hsk_level`.
- `validateExercise`: nuevo `ExerciseIssueKind` `'invalid_level'` si `exercise.hsk_level` no es entero o ningún `context.dictionary` tiene ese nivel. El vocabulario sigue comprobándose contra `max_level`, que `build-exercises.js` ya toma de `exercise.hsk_level`.

- [ ] **Step 1: Tests que fallan.**
  - Una tarea con `hsk_level: 4` y diccionario hasta 3 → `invalid_level`.
  - Una tarea con `hsk_level: 4`, slug `4-01-x` y una palabra de nivel 4 en el diccionario → sin `invalid_level` ni `invalid_slug`.
  - Un ejercicio sin `hsk_level` → `invalid_level`.
- [ ] **Step 2:** `npx vitest run packages/domain/src/expression packages/domain/src/exercises` → FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** tests → PASS, más `node scripts/build-communicative.js` y `node scripts/build-exercises.js` sin problemas.
- [ ] **Step 5:** commit `feat(corpus): tareas y ejercicios validan su nivel contra el sílabo presente`.

### Task 4: Toda pieza del corpus declara su nivel

**Files:** create `scripts/lib/corpus-levels.js` y `scripts/corpus-levels.test.js`; modify `scripts/build-readings.js`, que pasa a usar `syllabusLevels()`.

**Interfaces:**
- `syllabusLevels(seedDir?): number[]`: los n de `hsk<n>-words.json`, en orden. Hoy, `[1, 2, 3]`.
- `levelDeclarationIssues(seedDir?): Array<{ collection: string; id: string; detail: string }>` recorre:
  - `hsk-characters.json` (id `hanzi`);
  - `grammar-points.json` y `grammar/*.json` (`hsk_level-code`);
  - `grammar-prerequisites.json` (`hsk_level` y `requires_level`);
  - `units.json` (`code`);
  - `reading-series.json` (`code`);
  - `readings/*.json` (`slug`);
  - `communicative/*.json` (`slug`);
  - `exercises/*.json` (`slug`);
  - `exercises-pool.json` (índice);
  - `exam/` (vía `listExamLevels`).

  Cada pieza cuyo nivel no es un entero de `syllabusLevels()` es un issue. Si `listExamLevels` lanza un error, eso también es un issue.

- [ ] **Step 1: Tests que fallan.**
  - Sobre un `seedDir` temporal mínimo (`hsk1-words.json`, `hsk2-words.json` y una pieza por colección): una unidad sin `hsk_level` → un issue `{ collection: 'units.json', id: '<code>' }`.
  - Una lectura con `hsk_level: 5` → un issue.
  - Sobre el repositorio real: `levelDeclarationIssues()` → `[]` y `syllabusLevels()` → `[1, 2, 3]`.
- [ ] **Step 2:** `npx vitest run scripts/corpus-levels.test.js` → FAIL (módulo inexistente).
- [ ] **Step 3:** implementar. Las colecciones que falten en un `seedDir` se tratan como vacías.
- [ ] **Step 4:** tests → PASS.
- [ ] **Step 5:** commit `test(corpus): toda pieza declara un nivel del sílabo, o la build falla`.

### Task 5: Informe de cobertura mínima por nivel

**Files:** create `scripts/level-coverage.js` y `scripts/level-coverage.test.js`; modify `package.json`.

**Interfaces:**
- `LEVEL_TARGETS = { readings: { 1: 30, 2: 48, 3: 40 }, communicative: 16, exam_forms: 3 }`.
- `export const STRICT = false`. Lo cambia a `true` el Plan 20.
- `levelCoverage(seedDir?): Array<{ level, piece: 'readings'|'communicative'|'exercises'|'exam_forms', have, target, missing: string[] }>`:
  - para `exercises`, `have` es el número de unidades con `word_ids` que tienen al menos un ejercicio, `target` el número de unidades con `word_ids`, y `missing` los códigos de las unidades sin ejercicio;
  - para el resto, `missing` es `[]` y la carencia es `target - have`.
- `coverageGaps(rows) = rows.filter(row => row.have < row.target)`.
- `formatCoverage(rows): string`: una línea por nivel y pieza, `HSK n  lecturas  12/30  faltan 18`. Para los ejercicios, las primeras unidades sin ejercicio y un «…».
- CLI: `npm run coverage:levels` imprime el informe. Sale con código 0 salvo que `STRICT` esté activo y haya huecos.

- [ ] **Step 1: Tests que fallan.**
  - Sobre un `seedDir` temporal con 2 lecturas HSK 1, 1 tarea HSK 1, 2 unidades HSK 1 con palabras (una con ejercicio) y 1 forma `exam/hsk1/A`:
    - las filas de HSK 1 son `readings 2/30`, `communicative 1/16`, `exercises 1/2` con `missing: ['<código>']` y `exam_forms 1/3`.
  - Sobre el repositorio real: hay filas para los niveles 1, 2 y 3; se imprime `formatCoverage`; y `if (STRICT) expect(coverageGaps(rows)).toEqual([])`.
- [ ] **Step 2:** `npx vitest run scripts/level-coverage.test.js` → FAIL.
- [ ] **Step 3:** implementar y añadir `"coverage:levels": "node scripts/level-coverage.js"`.
- [ ] **Step 4:** tests → PASS, y `npm run coverage:levels` imprime el informe.
- [ ] **Step 5:** commit `feat(corpus): informe de cobertura mínima por nivel, en modo informe`.

### Task 6: Cierre

- [ ] Sustituir el párrafo «Hay que comprobar una cosa…» de `docs/PLAN_MAESTRO_MULTINIVEL.md` por el resultado de la verificación del sílabo, con enlace a este plan. Commit: `docs: el sílabo es el oficial 2025; resultado del Plan 17`.
- [ ] Ejecutar `npm test` en la raíz → exit 0. Si algún paso falla por algo de otra sesión, se comprueba que no es de este plan y se anota.
- [ ] Ejecutar `npm run coverage:levels` y copiar la cobertura a la sección «Resultado» de este plan. Commit: `docs(plan 17): resultado y cobertura por nivel`.

## Resultado (26-nov)

**Commits:**

| Commit | Qué |
|---|---|
| `8a60ea8` | Este plan |
| `1daf05c` | Simulacro por nivel de forma |
| `8a8e4ef` | Lecturas por nivel de serie y `syllabusLevels()` |
| `eadb236` | Tareas y ejercicios |
| `83310f8` | Contrato de niveles del corpus |
| `deb68fb` | Informe de cobertura |
| `85eef23` | Plan maestro |

**Verificación:**
- `npm test` sobre una exportación limpia de `HEAD`: vitest 103/103 ficheros y 923/923 tests.
- En el árbol compartido pasan los typechecks y el jest de la app.
- En ese árbol fallan 2 tests de lecturas, por el trabajo que otra sesión tiene sin commitear (16 lecturas de HSK 1 y 14 series nuevas, 7 de HSK 1 y 7 de HSK 3): `series_gap` y una inferencial pendiente. Ninguna de esas lecturas está en git.

**Cobertura en `master`** (`npm run coverage:levels`):

| Nivel | Lecturas | Tareas comunicativas | Unidades con ejercicio | Formas del simulacro |
|---|---|---|---|---|
| HSK 1 | 12/30 | 0/16 | 7/23 | 0/3 |
| HSK 2 | 48/48 | 24/16 | 11/27 | 3/3 |
| HSK 3 | 12/40 | 0/16 | 9/25 | 0/3 |

Con las 16 lecturas de HSK 1 que hay en curso, HSK 1 tendría 28/30 lecturas.

**Lo que no se ha generalizado.** Siguen con los niveles 1–3 escritos a mano:
- los importadores del sílabo (`import-syllabus.js`, `import-hsk-data.js`, `coverage-report.js`) y `build-grammar.js`. Deciden qué parte del sílabo se importa; no validan contenido.
- los recursos de escritura (`import-hanzi-data.js` y `build-handwriting-assets.js`), con `<= 2`.

## Lo que necesitan los planes 18–20

- **Plan 18:**
  - `exam-structure.json` por nivel. Hoy una forma de HSK 1 o 3 da `structure_level_mismatch`, que es lo esperado.
  - `hanzi-decomposition.json` y `build-handwriting-assets.js` sólo cubren caracteres hasta HSK 2 (`hsk_level <= 2`). Una parte 书写 1 de HSK 3 necesita los 150 caracteres de escritura de HSK 3.
- **Plan 19:**
  - 16 tareas comunicativas de HSK 1 y 16 de HSK 3;
  - ejercicios para las 16 unidades con palabras sin ejercicio de cada nivel (los códigos salen en el informe), también en HSK 2: 11/27.
- **Plan 20:**
  - lecturas: 18 de HSK 1 (2 con las que hay en curso) y 28 de HSK 3;
  - al terminar, poner `STRICT = true` en `scripts/level-coverage.js`;
  - las tres entradas de HSK 3 sin `meaning_es` (`点`, `才`, `该`).
- **Usuario:** confirmar en el PDF oficial las filas repetidas `过` (HSK 2) y `得` (HSK 3).
