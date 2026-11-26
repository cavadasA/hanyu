# P5 · Títulos en español — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** las unidades, los 165 puntos de gramática y las 48 lecturas tienen título en español, que se enseña con el chino al lado: «方位名词 · Palabras de lugar».

**Architecture:**
- **Contenido:** `server/db/seeds/grammar-titles-es.json` traduce cada título chino del sílabo. Hay 107 distintos; las unidades comparten título con su punto de gramática. Cada `server/db/seeds/readings/*.json` lleva `title_es`.
- **Seed:** `build-supabase-seed.js` falla si falta alguno y escribe `title_es` en `grammar_points`, `unit` y `reading`. La migración `2026112617` añade las columnas y las rellena en las bases existentes.
- **Capa de datos:** lee `title_es`. Para la unidad activa de Hoy y la de Ejercicios, lo busca en `unit` por `(hsk_level, code)` sin tocar las RPC.
- **App:** `bilingualTitle(zh, es)` pinta «zh · es».

## Global Constraints

- El chino siempre visible; el español al lado, no en su lugar.
- El validador forma parte del contrato del corpus (`npm test`) y del generador del seed.

## Review Focus

- **Un título nuevo del sílabo sin traducir:** el contrato falla y el generador lanza.
- **Una lectura nueva sin `title_es`:** lo mismo.
- **Sin red o una base sin migrar:** con `title_es` nulo, la app enseña sólo el chino, sin « · » colgando.

### Task 1: contenido y validador
- [ ] Tests del contrato del corpus: todo punto de gramática y toda unidad tienen traducción en el JSON, y toda lectura tiene `title_es` no vacío. Ver que fallan, escribir los datos y commit.

### Task 2: seed y migración
- [ ] Tests: `build-supabase-seed` lanza si falta un título; el seed generado inserta `title_es`; el contrato de migraciones comprueba la `2026112617`. Implementar, regenerar el seed, aplicar en local y commit.

### Task 3: capa de datos y app
- [ ] Tests:
  - `bilingualTitle`;
  - Gramática (lista y ficha), Lecturas (lista y lector), Hoy (unidad activa) y Ejercicios (unidad activa) enseñan «zh · es»;
  - la capa de datos lee `title_es`.
- [ ] Implementar y commit.

### Task 4: verificación en el simulador. Capturas `p5-*.png`.
