# Plan 20 · Lecturas de HSK 1 y HSK 3 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** HSK 1 y HSK 3 tienen un catálogo de lecturas igual de completo que HSK 2: 48 lecturas por nivel, nueve temas, series con personajes y audio por frase. La cobertura de lecturas pasa a ser estricta.

**Spec:** `docs/PLAN_MAESTRO_MULTINIVEL.md` (Plan 20) y el Plan 17 (`npm run coverage:levels`).

**Architecture:**
- **Contenido:** el mismo formato y los mismos validadores que HSK 2.
  - Un JSON por lectura en `server/db/seeds/readings/`, que se valida contra el nivel de su serie.
  - Preguntas literales y una inferencial al final, acepciones anotadas.
  - Audio provisional con edge-tts.
- **Volumen:** por decisión del usuario, se iguala con HSK 2 en vez de quedarse en el mínimo del Plan 17 (≥ 30 / ≥ 40). Quedan 9 series por nivel, que suman 48 episodios, y los formatos repartidos 16/16/16.
  - **HSK 1:** «安娜在中国», «汉语课», «张医生», «小月八岁了», «大卫去哪儿», «买东西», «小东生病了», «星期天» y «新朋友».
  - **HSK 3:** «我的新工作», «去南方旅游», «搬家», «准备考试», «哥哥结婚», «在网上买东西», «锻炼身体», «周末去哪儿» y «新邻居».
- **Catálogo:** `validateCatalogStructure` exige ya los nueve temas en cada nivel, no sólo en HSK 2.
- **Cobertura:** `LEVEL_TARGETS.readings` pasa a 48 en los tres niveles, y la estrictez es por pieza: `STRICT` es la lista de piezas estrictas, de momento `['readings']`. Las tareas comunicativas, los ejercicios y el simulacro siguen en modo informe hasta sus planes (18 y 19).

## Global Constraints

- **Vocabulario:** sólo del nivel de la serie o inferior. Los nombres propios, sólo personajes de la serie.
- **Longitud:** HSK 1, de 40 a 120 caracteres; HSK 3, de 150 a 400.
- **Sin tocar** los ficheros de los planes 16, 18 y 19 (planner y progreso, `exam*`, `communicative/`, `exercises/`).
- **Commits:** sólo con `-- <rutas>`, sin push.

## Review Focus

- **Un 只 «solo» en HSK 1:** es palabra de HSK 3; el validador no lo ve porque 只 existe en HSK 1 como clasificador.
- **Polífonos:** 还 «devolver» frente a «todavía», 长大, 得 y 站 «parada» frente a «ponerse de pie».
- **Un personaje que no aparece** en una lectura en primera persona da `character_absent`.
- **La estrictez de la cobertura** no debe romper piezas de otros planes.
- **El audio:** cada lectura nueva tiene manifiesto y clips en `media-index.json`.

---

### Task 1: catálogo de nueve temas por nivel — `scripts/build-readings.js` y su test
- [x] Test: con `--complete`, un nivel con un solo tema da `topic_missing`; las series de cada nivel suman 48 y cubren los nueve temas.

### Task 2: lecturas, audio y seed
- [x] 36 lecturas de HSK 1 y 36 de HSK 3, en 14 series nuevas.
- [x] Audio con edge-tts, `build-media`, seed regenerado y aplicado en local, `sync-media` local.

### Task 3: cobertura estricta de lecturas — `scripts/level-coverage.js` y su test
- [x] Tests: `LEVEL_TARGETS.readings` es `{ 1: 48, 2: 48, 3: 48 }`; `STRICT` es `['readings']`; en el repositorio no hay huecos de lecturas.

### Task 4: verificación
- [x] En el simulador, una lectura de HSK 1 y otra de HSK 3 con audio.
- [x] `npm test`: las lecturas y la cobertura pasan. Al cerrar, fallaban 3 tests de otros planes en curso: tareas comunicativas del Plan 19 (57 tareas frente a las 24 esperadas en el seed) y `planner/level.test.ts` del Plan 16, sin commitear.

## Resultado (27-nov)

- **Commits:** `de4c070` (nueve temas por nivel, cobertura de lecturas estricta y este plan) y `3c62ef0` (72 lecturas con audio). Antes, `40d6323`, `46dde46` y `d94770f` con las 24 primeras.
- **Catálogo:** 144 lecturas, 48 por nivel, nueve temas y formatos 16/16/16 en HSK 1 y HSK 3; 0 problemas con `--complete`. Base local: 48/48/48, todas con voz neuronal.
- **Cobertura:** las lecturas, 48/48 en los tres niveles, ya son estrictas. Las tareas comunicativas, los ejercicios y el simulacro siguen en modo informe para los planes 18 y 19.
- **Simulador:** [HSK 1, 我是医生](../../auditoria-ux-2026-11/l5-hsk1-medico.png) y [HSK 3, 聊天儿](../../auditoria-ux-2026-11/l6-hsk3-vecinos.png), con voz neuronal.
- **Pendiente:**
  - el audio es provisional (edge-tts), como el de HSK 2; los polífonos se revisan de oído en `content/audio/POLIFONOS.md`;
  - el título de la serie de bodas en HSK 3 (哥哥结婚) y otras series usan 结婚, que es HSK 3 y vale en su nivel.
