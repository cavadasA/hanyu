# Plan 18 — Simulacro por nivel: HSK 1 y HSK 3 junto al HSK 2

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que el simulacro exista para HSK 1, 2 y 3 con el formato 3.0 de cada 样卷 oficial: 3 formas por nivel, corregidas en servidor, con audio, imágenes, reanudación y pantalla completa, y que la app elija el nivel y guarde los resultados por nivel.

**Architecture:** la estructura deja de ser un fichero único de HSK 2 y pasa a vivir en cada nivel (`exam/hsk<n>/structure.json`). Cada parte declara su **tipo** (`kind`), y el código trabaja con tipos, no con códigos de parte: L1 del HSK 1 y L1 del HSK 2 son el mismo tipo (`image_triple`), pero L2 del HSK 1 es `audio_choice` y L2 del HSK 2 es `image_match`. El cargador añade el `kind` de la estructura a cada grupo, así que los ficheros de contenido no cambian y no hay dos fuentes de verdad. Añadir un nivel es añadir su carpeta: estructura, instrucciones y formas.

**Tech Stack:** el del Plan 12 (vitest, Jest, Supabase, `expo-audio`, Hanzi Writer) y edge-tts provisional (Plan 10).

**Spec:** `docs/PLAN_MAESTRO_MULTINIVEL.md` §Plan 18. Fuentes: `HSK（一级）样卷.pdf` y `HSK（三级）样卷.pdf`, del mismo zip oficial que el del HSK 2.

## Formato oficial (Tarea 1, ya hecha al escribir el plan)

Fuente: zip «Sample Questions» de https://www.chinesetest.cn/syllabus (`HSK3.0.zip`, 395 322 335 bytes, Last-Modified 9-sep-2026). Se leyeron por rangos solo los PDF y mp3 de HSK 1 y HSK 3. Transcripción en `docs/hsk/hsk1-3.0-estructura.md` y `docs/hsk/hsk3-3.0-estructura.md`.

| | HSK 1 | HSK 2 (Plan 12) | HSK 3 |
|---|---|---|---|
| Preguntas | 40 | 60 | 70 |
| 听力 | 20, ~12 min (mp3 13:14,5) | 25, ~17 min | 30, ~23 min (mp3 24:07,7) |
| Hoja de respuestas | 3 min | 3 min | 5 min |
| 阅读 | 20, 20 min | 25, 25 min | 30, 30 min |
| 书写 | — | 10, 10 min | 10, 20 min |
| Datos personales | 5 min | 5 min | 5 min |
| Total | ~40 min | ~60 min | ~83 min |
| Pinyin impreso | en todo | en todo | no (solo sobre el hueco de 书写 1) |

Tipos de parte (`kind`) y dónde aparecen:

| kind | Qué es | HSK 1 | HSK 2 | HSK 3 |
|---|---|---|---|---|
| `image_triple` | audio; 3 imágenes propias por pregunta | L1 | L1 | — |
| `image_match` | audio o frase; imagen de un grupo de 5–6 | L3, R1 | L2, R1 | L1 (2 grupos) |
| `audio_choice` | audio (y pregunta en audio, si la hay); 3 respuestas impresas | L2 (sin pregunta), L4 | L3 | L2, L3 (29–30 comparten texto) |
| `bank_match` | frase; su respuesta de un banco | R2 | R3 | R1 (2 grupos) |
| `bank_fill` | frase con （ ）; palabra de un banco | R3 | R2 | R2 (2 grupos) |
| `passage_choice` | texto + pregunta ★; 3 respuestas | R4 | R4 | R3 (57–58 y 59–60 comparten texto) |
| `component` | carácter sin un componente; componente del banco | — | W1 | — |
| `handwrite` | frase con （ ）; escribir el carácter | — | W2 | W1 (pinyin solo sobre el hueco) |
| `sentence` | 造句: una frase con la palabra dada | — | — | W2 |

Novedades frente al HSK 2:
- **Texto compartido** por dos preguntas (HSK 3 L3 29–30 y R3 57–58, 59–60). En 听力 se anuncia («第29到30题是根据下面一段话：»), suena el texto, luego cada pregunta con su pausa, y el bloque entero se repite (medido en el mp3, 1294,8–1424,5 s).
- **Aviso de inicio por grupo** en HSK 3 L1 («现在开始第6到10题», 221,3 s); en HSK 2 el grupo 2 de L2 empezaba sin aviso.
- **造句** (HSK 3 W2): la muestra da «参考答案», no una respuesta única; en el examen real la corrige un examinador. Aquí se corrige con reglas explícitas y se dice así en el resultado (ver Tarea 4).

## Global Constraints

- No se copia contenido de las muestras (preguntas, imágenes, audio, clave): solo estructura.
- `official_scale: null` en los tres niveles: ni las muestras ni el programa dan puntuación.
- Vocabulario de cada forma: hasta su nivel (Plan 17, `form.level`). 书写 a mano: caracteres `handwriting` hasta el nivel.
- El HSK 2 no cambia de contenido ni de comportamiento: sus 3 formas siguen pasando y su `exam-forms.json` solo cambia en lo que añade la generalización (`kind`).
- Ningún validador con excepciones. Ningún secreto en el repo.
- Ficheros de este plan: `exam*`, `server/db/seeds/exam/`, `content/{images,audio}/exam/`, `apps/mobile/src/exam/`, `apps/mobile/app/exam/`, `packages/*/src/**/exam*`, `scripts/*exam*`, una migración nueva. Fuera de eso, solo cambios pequeños en `ProgressScreen`, `TodayScreen`, `PracticeHomeScreen` y `ExercisesScreen` (planes 15/16 trabajan ahí): commits con `-- <rutas>`.

## Review Focus

1. **HSK 2 intacto:** las formas A–C del HSK 2 dan las mismas preguntas, la misma línea de tiempo y la misma nota tras la generalización.
2. **Texto compartido:** las dos preguntas cuentan como dos en el total; la pantalla de 听力 marca la pregunta activa por reloj también dentro del bloque compartido.
3. **造句:** una frase sin la palabra, sin puntuación final o demasiado corta es fallo; la respuesta de referencia nunca llega al cliente antes de entregar.
4. **Fases por nivel:** HSK 1 no tiene 书写: al acabar 阅读 se entrega. La hoja de respuestas dura 5 min en HSK 3.
5. **Reanudar:** el progreso guardado lleva nivel y forma; reanudar desde Hoy abre el nivel correcto.

## File Structure

**Se crean:**
- `docs/hsk/hsk1-3.0-estructura.md`, `docs/hsk/hsk3-3.0-estructura.md`.
- `server/db/seeds/exam/hsk{1,2,3}/structure.json` (el de HSK 2 sale de `exam-structure.json`, que se borra).
- `server/db/seeds/exam/hsk{1,3}/instructions.json` y `server/db/seeds/exam/hsk{1,3}/{A,B,C}/*.json`.
- `content/images/exam/hsk{1,3}/{A,B,C}/` (+ `manifest.json`), SVG nuevos en `content/images/exam/svg/`, audio en `content/audio/exam/hsk{1,3}/…`.
- `supabase/migrations/2026112710_exam_levels.sql`.
- `apps/mobile/src/exam/SentenceWrite.tsx` (vista de 造句) y su test.

**Se modifican:** `packages/domain/src/exam/{types,validate,timeline,score}.ts` (+ tests), `packages/domain/src/analytics/exam.ts`, `scripts/lib/{exam,exam-audio}.js`, `scripts/build-exam.js`, `scripts/build-supabase-seed.js`, `scripts/synthesize-audio.js`, `scripts/render-exam-images.js`, `scripts/exam-structure-contract.test.js`, `packages/data/src/repositories/exam.ts`, `apps/mobile/src/exam/*`, `apps/mobile/app/exam/[form].tsx`.

---

### Task 1: Estructura por nivel

**Interfaces:**
- `exam/hsk<n>/structure.json` = el `ExamStructure` de hoy más:
  - `printed_pinyin: boolean`;
  - por parte, `kind: ExamPartKind`;
  - en 听力, `max_audio_ms` (HSK 1 14 min, HSK 2 18, HSK 3 25: el mp3 de la muestra redondeado al minuto siguiente);
  - en `group_shapes`, `shared_stimulus?: true` para los grupos de texto compartido;
  - por parte de 听力, `group_start?: true` si cada grupo tiene su propio aviso de inicio.
- `loadExamStructure(level, dir = examDir)` en `scripts/lib/exam.js`. Sin `structure.json` en una carpeta de nivel, lanza.

- [x] **Step 1:** transcribir HSK 1 y HSK 3 en `docs/hsk/`, con fuentes y tiempos medidos (silencedetect −35 dB y whisper en el tramo compartido).
- [x] **Step 2 (test):** `scripts/exam-structure-contract.test.js` por nivel: suma de preguntas (40/60/70), `options − example_uses ≥ questions`, cada `kind` es uno conocido, ninguna parte ✓/✗, los minutos de la portada.
- [x] **Step 3:** mover y escribir los tres `structure.json`; `loadExamStructure(level)`. Commit `docs(exam): estructura 3.0 de HSK 1 y HSK 3, y estructura por nivel`.

### Task 2: Tipos de parte y validadores

**Interfaces:**
```ts
export type ExamPartKind = 'image_triple' | 'image_match' | 'audio_choice' | 'bank_match' | 'bank_fill'
  | 'passage_choice' | 'component' | 'handwrite' | 'sentence';
export type ExamPartCode = string;                      // 'L1'…'L4', 'R1'…'R4', 'W1', 'W2'
export interface Printed { zh: string; pinyin?: string }
export type ExamGroup = { part: ExamPartCode } & (
  | { kind: 'image_triple'; example?; items: Array<{ audio: ExamLine[]; images: [string, string, string]; answer }> }
  | { kind: 'image_match'; images: string[]; example?; items: Array<{ audio?: ExamLine[]; text?: Printed; answer }> }
  | { kind: 'audio_choice'; audio?: ExamLine[];           // texto compartido por todas las preguntas del grupo
      example?; items: Array<{ audio?: ExamLine[]; question?: ExamLine; options: [Printed, Printed, Printed]; answer }> }
  | { kind: 'bank_match' | 'bank_fill'; bank: Printed[]; example?; items: Array<{ text: Printed; answer }> }
  | { kind: 'passage_choice'; passage?: Printed; items: Array<{ passage?: Printed; question: Printed; options; answer }> }
  | { kind: 'component'; bank: string[]; example?; items: Array<{ word: Printed; target_index; answer }> }
  | { kind: 'handwrite'; items: Array<{ sentence: Printed; blank_pinyin?: string; answer: string }> }
  | { kind: 'sentence'; example?: { word: Printed; answer: string }; items: Array<{ word: Printed; answer: string }> });
export function examPartKind(structure: ExamStructure, part: ExamPartCode): ExamPartKind;
export function examSentenceIssues(sentence: string, word: string): Array<'word_missing' | 'too_short' | 'no_final_punctuation' | 'not_chinese'>;
```
- Nuevos `ExamIssueKind`: `kind_mismatch`, `pinyin_not_printed`, `shared_stimulus_invalid`, `sentence_invalid`.
- `checkPrinted` según `structure.printed_pinyin`: con `true`, falta pinyin → `missing_pinyin`; con `false`, sobra → `pinyin_not_printed` (la pantalla no lo enseña; no se guarda lo que no se usa). En `handwrite` con `printed_pinyin: false`, `blank_pinyin` es obligatorio.
- Texto compartido: un grupo con `audio`/`passage` de grupo casa con una forma `shared_stimulus` y sus preguntas no llevan estímulo propio; uno sin él necesita estímulo en cada pregunta. Cualquier mezcla → `shared_stimulus_invalid`.
- `sentence`: la `answer` (frase de referencia) pasa `examSentenceIssues` y el vocabulario del nivel.
- Regla de 造句, la misma en dominio y en SQL: contiene la palabra; al menos `len(palabra) + 3` caracteres chinos; acaba en 。！？; solo caracteres chinos y puntuación china.

- [x] **Step 1: failing tests:** grupo con `kind` distinto del de la estructura → `kind_mismatch`; HSK 3 con pinyin → `pinyin_not_printed`; HSK 1 sin pinyin → `missing_pinyin`; `handwrite` HSK 3 sin `blank_pinyin` → `missing_pinyin`; `passage_choice` con texto de grupo y texto propio → `shared_stimulus_invalid`; `examSentenceIssues('我饱了', '饱')` → `too_short`, `('我很饱。', '饿')` → `word_missing`; `sentence` con referencia inválida → `sentence_invalid`; la forma A del HSK 2 sigue sin issues.
- [x] **Step 2–4:** FAIL → implementar → PASS. Commit `feat(exam): tipos de parte comunes a los tres niveles`.

### Task 3: Línea de tiempo y audio por nivel

- Las partes de 听力 salen de la estructura (`L1…L4`), no de una lista fija.
- `group_start`: antes de cada grupo tras el primero, un clip `L1-start-2` con su aviso.
- Grupo `audio_choice` con `audio` compartido: un clip de aviso `L3-shared-1`, y por cada reproducción: el texto (`L3-s1`, entrada `item` de la primera pregunta), `question_gap_ms`, y cada pregunta (`L3-q09`, `L3-q10`) seguida de `pause_after_item_ms`.
- `audio_choice` sin `question`: el clip es solo el audio (HSK 1 L2).
- Tope de duración: `max_audio_ms` de la estructura.
- `instructions.json` de cada nivel: `parts.<code>.{instruction,start,group_starts?,shared?}`.

- [x] **Step 1: failing tests:** HSK 1 con 4 partes produce claves `L4-*`; `group_start` añade `L1-start-2` antes del ítem 6; el bloque compartido suena 2 veces y la pregunta 10 tiene su entrada; HSK 2 da la misma línea de tiempo que antes (comparada con `exam-forms.json`).
- [x] **Step 2–4:** FAIL → implementar → PASS. Commit `feat(exam): línea de tiempo y clips de 听力 por nivel`.

### Task 4: Build, seed, migración y datos

- `build-exam` valida cada forma con la estructura de su nivel y emite `kind` en cada grupo.
- `build-supabase-seed` emite una fila de `exam_structure` por nivel.
- Migración `2026112710_exam_levels.sql`:
  - `exam_attempt.part_code` admite `^[LRW][1-9]$` (HSK 1 tiene L4).
  - `submit_exam_attempt` corrige por `kind`: `handwrite` por carácter; `sentence` con la regla de 造句 (`exam_sentence_ok`); el resto por índice.
  - `exam_strip_answers` también quita la `answer` del grupo compartido (no la hay) y deja `shown_answer` en el ejemplo de `sentence`.
  - `get_exam_form` devuelve `structure` (minutos por sección, hoja de respuestas) de `exam_structure`.
- `packages/data`: `ServedExamForm.structure`; `listExamAttempts(level)` sin cambios.

- [x] **Step 1: failing tests:** seed con 3 filas de `exam_structure`; contrato SQL (`scripts/*migration*.test.js`) con la regla de 造句 y el check de `part_code`; `getExamForm` mapea `structure`.
- [x] **Step 2–4:** implementar → PASS; `supabase db reset` local y prueba de `get_exam_form(1|2|3)`. Commit `feat(exam): simulacro por nivel en servidor`.

### Task 5: App — el examen de cualquier nivel

- `ExamRunner` recibe `level`; fases según las secciones de `form.structure` (sin 书写 en HSK 1: tras 阅读 se entrega); minutos de `form.structure`; textos de la pantalla de inicio calculados.
- Vistas por `kind`; `TextChoice` y `ListeningSection` con texto/audio compartido; `HandwriteBlank` con `blank_pinyin`; `SentenceWrite` (campo de texto, sin ayudas).
- `ExamResult`: títulos de parte por código y sección; nota sobre 造句 si la forma la tiene.
- Progreso guardado con nivel (ya lo lleva) y reanudar abre `/exam/<forma>?level=N`.

- [x] **Step 1: failing tests:** HSK 1 sin 书写 entrega tras 阅读; HSK 3 hoja de respuestas de 5 min; `SentenceWrite` envía el texto; `TextChoice` con texto compartido lo pinta una vez; los tests del HSK 2 siguen pasando.
- [x] **Step 2–4:** FAIL → implementar → PASS. Commit `feat(exam): el simulacro de cualquier nivel en el móvil`.

### Task 6: Elegir nivel y Progreso por nivel

- `/exam/next?level=N`; sin `level`, `exam_level` (si `goal = 'exam'`) o `current_level`.
- La tarjeta del simulacro (Práctica) deja elegir HSK 1–3, con el nivel por defecto marcado.
- `ExamReadinessCard` muestra una línea por nivel con intentos; Progreso pide los intentos de los tres niveles.

- [x] **Step 1: failing tests:** nivel por defecto según ajustes; la tarjeta de Progreso con intentos de HSK 1 y 3 enseña ambos.
- [x] **Step 2–4:** FAIL → implementar → PASS. Commit `feat(exam): elegir el nivel del simulacro y resultados por nivel`.

### Task 7: Contenido HSK 1 (formas A, B, C)

Por forma: 40 preguntas, imágenes del catálogo SVG (y dibujos nuevos si hacen falta), `render-exam-images hsk1/<forma>`, `synthesize-audio --exam hsk1/<forma> --provider edge`, `build-media`, `build-exam`. Commit por forma: `content(exam): HSK 1 forma A`.

### Task 8: Contenido HSK 3 (formas A, B, C)

Igual, 70 preguntas por forma, sin pinyin, con 造句. Commit por forma.

### Task 9: Verificación

- `npm test` exit 0 (salvo fallos ajenos documentados), `npm run coverage:levels` con 3/3 formas por nivel.
- Simulador iOS (iPhone 18 Pro) contra el Supabase local: un simulacro de HSK 1 y otro de HSK 3, 听力 a ritmo real, 阅读 y 书写 cerrados con los botones de terminar antes, resultado, y Progreso con ambos. Capturas.

---

## Resultado (27-nov-2026)

Commits, en orden: 3df13de (estructura y transcripciones), b9e1d63 (tipos de parte y
validadores), 2388a56 (línea de tiempo), 5352261 (servidor: migración 2026112710, pgTAP,
seed), fd7f577 (trazos HSK 1–3), e4b7678 (app por nivel), 659cf7a (elegir nivel y
Progreso por nivel), 71b569e (audio sin pinyin), 793b941 · 06ec9ee · 3c9f4a4 (HSK 1 A, B,
C), a499190 · dc3459e · 63aed4d (HSK 3 A, B, C), 8517f98 (build de las 9 formas).

| Nivel | Formas | Preguntas por forma | 听力 (audio edge-tts) | Imágenes por forma |
|---|---|---|---|---|
| HSK 1 | A, B, C | 40 | 10:50–10:51 | 24–25 |
| HSK 2 | A, B, C | 60 (sin cambios) | 13:26–13:29 | 35 |
| HSK 3 | A, B, C | 70 | 17:49–17:59 | 11 |

- `npm test`: exit 0 (5 pasos verdes; pgTAP se omite sin `SUPABASE_TEST_DATABASE_URL`). La
  prueba pgTAP `exam_forms.sql` se pasó aparte contra la base local por Docker: 22/22.
- `npm run coverage:levels`: simulacro 3/3 en HSK 1, 2 y 3.
- `build-exam`: 9 formas, 0 issues, ninguna pregunta repetida entre formas ni entre niveles.
  El validador cazó durante la escritura una palabra de HSK 2 en HSK 1 (回来), un «点儿»
  suelto y caracteres sueltos fuera de vocabulario (香, 重, 黑, 色, 同); se reescribieron.
- El HSK 2 sale idéntico salvo el `kind` de cada grupo (comprobado contra el
  `exam-forms.json` anterior).
- Imágenes: todas del catálogo SVG propio (`content/images/exam/svg/`); no hizo falta
  ningún dibujo nuevo ni codex.
- Datos de Make Me a Hanzi ampliados de HSK 1–2 a HSK 1–3 (655 caracteres) para escribir
  a mano en 书写 1 del HSK 3; los 372 que ya había no cambian.
- Base local: migración aplicada con `psql` y formas cargadas por upsert, sin `db reset`
  (la base la comparten otras sesiones). Medios subidos con `sync-media`.

### Verificación en el simulador (iPhone 18 Pro, Supabase local)

Capturas en `docs/plan-18-simulacro-por-nivel/`.
- **HSK 1, forma A** (`hanyu://exam/next?level=1`): pantalla previa con el selector HSK 1·2·3 y
  los minutos del nivel (12 + 3 + 20, «unos 35 minutos»); 听力 entero a ritmo real (10:50),
  con las 4 partes y respuestas impresas con pinyin; hoja de respuestas de 3 min cerrada con
  «Pasar a 阅读»; al final de 阅读 el botón es «Entregar» (no hay 书写). Resultado: las 5
  respuestas marcadas cuentan (听力 2/20, 阅读 3/20) en las 8 partes del HSK 1.
- **HSK 3, forma A** (`?level=3`): 听力 entero (17:56) sin pinyin; durante el texto
  compartido 29–30 la pantalla marca «pregunta 29» por reloj; hoja de respuestas de 5 min;
  阅读 con el texto 59–60 pintado una vez sobre sus dos preguntas y «Terminar 阅读»; 书写 1 con
  el pinyin sobre el hueco y 山 escrito a mano y reconocido; 造句 con su ejemplo resuelto.
  Resultado: 听力 3/30, 阅读 2/30, 书写 2/10; la frase con 照片 cuenta, «我刚才看见他了» (sin
  «。») no, y cada 造句 enseña la frase de referencia.
- **Progreso**: «Simulacro HSK 1: último 13 %» y «Simulacro HSK 3: último 10 %», cada uno con
  su parte más floja.
- El simulador no deja escribir chino desde el Mac: las frases de 造句 se pegaron con
  `simctl pbcopy` (en UTF-8) y el menú «Paste» del campo.

---

## Criterio de salida

1. `npm test` en verde; `build-exam` con 9 formas y 0 issues.
2. `coverage:levels`: `exam_forms` 3/3 en HSK 1, 2 y 3.
3. Simulador: HSK 1 y HSK 3 recorridos, con capturas.

## Lo que este plan deja sin resolver

- Revisión por un profesor de las 6 formas nuevas y de la regla de 造句.
- Audio definitivo (Azure) en lugar de edge-tts.
- La escala oficial de puntuación del 3.0.
