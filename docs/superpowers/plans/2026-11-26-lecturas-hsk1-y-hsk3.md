# Lecturas de HSK 1 y HSK 3 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** catálogo de lecturas graduadas también en HSK 1 (para el arranque, P7 de la auditoría UX) y en HSK 3 (para quien ya pasa del HSK 2). Que Hoy las proponga y que la lista de Lecturas las enseñe.

**Architecture:**
- **Contenido:** el de siempre, con las mismas reglas que HSK 2: un JSON por lectura en `server/db/seeds/readings/`, que pasa `validateReading` (vocabulario del nivel o inferior, longitud del nivel, preguntas literales y una inferencial al final) y `readingSenses` (pinyin alineado, acepciones resueltas).
- **Volumen:** 12 lecturas de HSK 1 (dos series de 6) y 12 de HSK 3 (dos series de 6). Formatos repartidos 4/4/4 (`short_text`, `story`, `dialogue`) en cada nivel.
- **Series por nivel:** las declaraciones de `reading-series.json` ganan `hsk_level` (sin campo = 2). `validateCatalogStructure` comprueba cada nivel por separado:
  - HSK 2 sigue exigiendo los nueve temas y 48 episodios;
  - HSK 1 y HSK 3 sólo exigen los temas de sus propias series.
- **Audio:** como en HSK 2, provisional con edge-tts (`npm run synthesize-audio <slug> --provider edge`), `build-media` y `sync-media` a la base local.
- **App:**
  - la lista de Lecturas ofrece HSK 1, 2 y 3;
  - `getReadingPlannerInput` mira el nivel actual y el anterior, así que a un alumno de HSK 2 que empieza, Hoy le propone primero las de HSK 1, que son las asequibles.

**Tech Stack:** JSON de contenido, Node (scripts de build), vitest y jest.

## Global Constraints

- **Vocabulario:** sólo del nivel de la lectura o inferior, según `hsk{1,2,3}-words.json`. Los nombres propios sólo pueden ser personajes de la serie.
- **Longitud** en caracteres: HSK 1, de 40 a 120; HSK 3, de 150 a 400.
- **Preguntas:** al menos tres, con las respuestas repartidas entre posiciones, y una inferencial al final con `rationale_es`.
- **Idioma:** traducciones y `title_es` en español de España.
- **Audio:** el edge-tts es provisional, como el de HSK 2 (`provisional: true` en el manifiesto).

## Review Focus

- **Nombres propios:** un personaje de una serie que se cuela en otra da `unknown_vocabulary`.
- **Polífonos** (还, 长, 得, 了, 觉): el pinyin debe ser el del sentido de la frase. `pinyin-pro` se revisa a mano.
- **El planificador con dos niveles:** a igualdad de asequibilidad, ¿cuál va primero? El orden del catálogo, que va por nivel, así que HSK 1 va antes.
- **La lista de un alumno de HSK 1:** sigue abriendo en HSK 2 (por defecto), pero puede cambiar a HSK 1.
- **Los tests del catálogo:** el «48 lecturas y 9 temas» pasa a ser sólo de HSK 2.

---

### Task 1: series por nivel

**Files:** Modify `packages/domain/src/reading/series.ts` (`hsk_level?` en `SeriesDeclaration`), `scripts/build-readings.js` (`validateCatalogStructure` por nivel) y `scripts/build-readings.test.js`.

- [ ] Tests:
  - las series de HSK 2 suman 48 y cubren los nueve temas;
  - una serie de HSK 1 completa, con sólo su tema, no da `topic_missing`;
  - una lectura de HSK 1 en una serie declarada de HSK 2 da `series_unknown`.
- [ ] Implementar y commit.

### Task 2: lecturas de HSK 1 y HSK 3

**Files:** Create `server/db/seeds/readings/<serie>-0N-*.json` (24) y `content/audio/readings/<slug>/`. Modify `server/db/seeds/reading-series.json`, `server/db/seeds/media-index.json` y `supabase/seed.sql`.

- [ ] `npm run build-readings -- --complete` sin problemas.
- [ ] Audio de cada lectura y `build-media`.
- [ ] Regenerar el seed y aplicarlo en local.
- [ ] Commit por nivel.

### Task 3: app y plan

**Files:** Modify `apps/mobile/src/screens/ReadingsScreen.tsx` (`LEVELS = [1, 2, 3]`), `packages/data/src/repositories/readings.ts` (nivel actual y anterior) y sus tests.

- [ ] Tests:
  - la lista ofrece HSK 1, 2 y 3;
  - `getReadingPlannerInput(2)` pide los niveles 1 y 2, y `getReadingPlannerInput(1)` sólo el 1.
- [ ] Implementar y commit.

### Task 4: verificación en el simulador

- [ ] Lista de HSK 1 y de HSK 3, una lectura de cada nivel con audio. Hoy propone una de HSK 1 al usuario de prueba.
