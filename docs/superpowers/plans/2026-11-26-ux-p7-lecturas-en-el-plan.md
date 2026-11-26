# P7 · Lecturas en el plan diario — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hoy propone una lectura cada día que quede alguna por leer, con una regla clara, y «Empezar lectura» abre esa lectura.

**Architecture:**
- La regla vive en `buildDailyPlan` (`packages/domain/src/planner/plan.ts`):
  1. **Lectura ideal:** si alguna lectura puntúa por encima de 0 con `rankContent` (umbral de comprensibilidad sin cambios, 92–98 %), se propone la mejor, como ahora.
  2. **Lectura con ayuda:** si no, se propone la más asequible entre las que no se han terminado ni se han visto hace poco. Gana la que tiene mayor proporción de palabras conocidas, en estudio u objetivo; si empatan, la primera en el orden del catálogo (serie e índice), para empezar las series por el principio. El paso lleva `payload.assisted = true` y la razón `{ kind: 'with_help', ratio }`.
  3. **Sin lectura:** sólo cuando no quedan lecturas sin terminar o vistas hace poco (`no_suitable_content`), o no hay catálogo.
- `LearnerModel` gana `learning_word_ids?` (palabras en el SRS que aún no llegan a «conocidas»). `DailyPlanInput` gana `finished_reading_ids?`.
- En la capa de datos, `getReadingPlannerInput` devuelve también `learning_word_ids` (tokens con estado `learning`), y `getToday` pasa eso y las lecturas terminadas.
- En la app, «Empezar lectura» abre `/practice/readings/<slug>`, y con `assisted` añade `?pinyin=1`. El lector arranca con el pinyin visible si recibe ese parámetro.

**Tech Stack:** TypeScript, vitest (domain y data), jest (mobile).

## Global Constraints

- El umbral de comprensibilidad no cambia: la auditoría pide decidirlo con datos de la beta.
- Las lecturas de HSK 1 son trabajo de contenido y quedan como pendiente en el informe; esta regla funciona igual cuando lleguen.
- Español de España, con tuteo.

## Review Focus

- **Un usuario nuevo, con todo al 0 %:** recibe la primera lectura de la primera serie, con ayuda, y no «ninguna encaja».
- **Todas las lecturas terminadas:** el paso dice que no hay ninguna adecuada; no repite una ya leída.
- **Una lectura ideal y otra con más palabras conocidas pero fuera del rango:** gana la ideal y no lleva `assisted`.
- **Un enlace con `?pinyin=1` a una lectura:** el pinyin sale activado y se puede ocultar.
- **El id del plan es el slug**, que es lo que espera `getReading`.

---

### Task 1: la regla en `packages/domain`

**Files:** Modify `packages/domain/src/planner/plan.ts`, `rank.ts` (tipo `with_help` y `learning_word_ids`) y `plan.test.ts`.

- [ ] Tests:
  - sin lectura ideal, propone la más asequible con `assisted: true` y la razón `with_help`;
  - el empate va por orden del catálogo;
  - excluye terminadas y vistas hace poco, y si no queda ninguna, `no_suitable_content`;
  - las palabras en estudio cuentan para elegir la más asequible;
  - con una lectura ideal, gana esa y no lleva `assisted`.
- [ ] Implementar y commit.

### Task 2: datos y app

**Files:** Modify `packages/data/src/repositories/readings.ts`, `today.ts` y sus tests; `apps/mobile/src/lib/planCopy.ts`, `TodayScreen.tsx`, `ReadingDetailScreen.tsx` y sus tests.

- [ ] Tests:
  - `getToday` pasa `learning_word_ids` y las lecturas terminadas al plan;
  - Hoy: «Empezar lectura» abre `/practice/readings/r1` y, con `assisted`, `/practice/readings/r1?pinyin=1`; la razón `with_help` se lee «Con pinyin para ayudarte: conoces el N % de las palabras»;
  - el lector con `pinyin=1` arranca con el pinyin visible.
- [ ] Implementar y commit.

### Task 3: verificación en el simulador

- [ ] Hoy propone una lectura con ayuda al usuario de prueba, «Empezar lectura» abre esa lectura con pinyin. Capturas `p7-*.png`.
