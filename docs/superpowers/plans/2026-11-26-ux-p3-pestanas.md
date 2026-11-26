# P3 · Pestañas: el simulacro en Práctica y Progreso en Tú — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- El simulacro HSK 2 es la primera entrada del índice de Práctica.
- Progreso vive dentro de Tú, con una cabecera que vuelve a Tú.
- Ningún enlace interno ni deep link queda roto.

**Architecture:**
- La pestaña `you` pasa a ser una pila `app/(app)/you/` (`_layout` con `initialRouteName: 'index'`, `index` y `progress`).
- `app/(app)/progress.tsx` redirige a `/you/progress`, por los deep links antiguos.
- Hoy abre Progreso con `openInTab('/you/progress')`.
- Un test recorre el código, saca todos los enlaces internos literales y comprueba que cada uno tiene una ruta en `app/`.

## Global Constraints

- Sin cambios en la barra de pestañas: siguen siendo Hoy, Repasos, Práctica, Biblioteca y Tú.
- Español de España, con tuteo.

## Review Focus

- **Deep link `hanyu:///progress`:** sigue funcionando gracias a la redirección.
- **Volver desde Progreso:** a Tú, tanto con la cabecera como con el gesto.
- **Enlaces con parámetros** (`/legal/terminos?from=you`, `/cards?deckId=…`): el comprobador ignora la query.

### Task 1: comprobador de enlaces internos
- [ ] `src/navigation/links.test.ts`: cada `push/replace/openInTab/href` literal con una ruta absoluta casa con un fichero de `app/`; `${…}` cuenta como un segmento dinámico. Commit.

### Task 2: simulacro en Práctica
- [ ] Test en `content-navigation.test.tsx`: la tarjeta «Simulacro HSK 2» es la primera y lleva a `/exam/next`. Implementar y commit.

### Task 3: Progreso dentro de Tú
- [ ] Tests:
  - Tú: «Tu progreso» lleva a `/you/progress`;
  - Hoy: «Ver analítica» llama a `openInTab('/you/progress')`;
  - router: `/progress` acaba en Progreso, y volver lleva a Tú.
- [ ] Implementar (`you/_layout.tsx`, `you/index.tsx`, `you/progress.tsx` y la redirección `progress.tsx`) y commit.

### Task 4: verificación en el simulador. Capturas `p3-*.png`.
