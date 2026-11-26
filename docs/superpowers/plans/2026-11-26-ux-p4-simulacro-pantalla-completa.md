# P4 · Simulacro a pantalla completa — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** durante el simulacro no hay barra de pestañas. Se sale sólo con «Salir del simulacro», que confirma y ofrece guardarlo para reanudarlo, y Hoy avisa cuando hay uno a medias.

**Architecture:**
- El simulacro pasa a la ruta raíz `app/exam/[form].tsx`, fuera de `(app)`, así que se queda sin pestañas. Tiene su propia guarda de sesión.
- La ruta antigua `/practice/exam/[form]` redirige a `/exam/[form]`, para no romper enlaces ni deep links.
- Como la raíz es un `Slot` sin historial, salir del simulacro es un `router.replace('/practice')`.
- `findExamInProgress(userId)` en `examProgressStore` busca un simulacro guardado y vigente para Hoy.

**Tech Stack:** Expo Router, AsyncStorage y jest.

## Global Constraints

- El progreso se sigue guardando en cada respuesta, como ahora. «Guardar y salir» no tiene que guardar nada nuevo: sólo sale.
- El reloj de pared sigue mandando, y el aviso lo dice.
- Español de España, con tuteo.

## Review Focus

- **Salir sin querer:** el gesto ya está desactivado y la pestaña ya no existe. Queda «Salir», que confirma.
- **Un simulacro guardado de otro usuario o de hace más de un día:** Hoy no lo ofrece.
- **Un enlace viejo a `/practice/exam/next`:** redirige y no da 404.
- **El resultado:** «Cerrar» lleva a Práctica y no a una pantalla vacía.
- **Salir en la pantalla de inicio**, antes de empezar: vuelve sin preguntar.

---

### Task 1: «Salir del simulacro» en el runner

**Files:** Modify `apps/mobile/src/exam/ExamRunner.tsx` y `apps/mobile/src/exam/ExamRunner.test.tsx`.

- [ ] Tests:
  - en la pantalla de inicio, «Volver» llama a `replace('/practice')`;
  - durante 听力, «Salir del simulacro» abre `Alert` con el título «¿Salir del simulacro?» y los botones «Seguir con el examen», «Guardar y salir» y «Salir sin guardar»;
  - «Guardar y salir» llama a `replace('/practice')` y el progreso sigue en `loadExamProgress`;
  - «Salir sin guardar» lo borra y sale;
  - el «Cerrar» del resultado llama a `replace('/practice')`.
- [ ] Implementar y commit.

### Task 2: ruta raíz sin pestañas y redirección de la antigua

**Files:**
- Create: `apps/mobile/app/exam/[form].tsx` y `apps/mobile/src/navigation/examRoute.test.tsx`
- Modify: `apps/mobile/app/(app)/practice/exam/[form].tsx` (pasa a redirigir), `apps/mobile/src/screens/ExercisesScreen.tsx` (`/exam/next`) y su test

- [ ] Tests con `renderRouter` y `Tabs` en `(app)`:
  - `/practice/exam/next` acaba en la pantalla del simulacro;
  - en ella no hay botones de pestaña.
- [ ] Implementar y commit.

### Task 3: aviso en Hoy

**Files:**
- Modify: `apps/mobile/src/exam/examProgressStore.ts` (`findExamInProgress`) y su test, y `apps/mobile/src/screens/TodayScreen.tsx` con su test

**Interfaces:**
- Produces: `findExamInProgress(userId: string): Promise<ExamProgress | null>`. Devuelve el más reciente del usuario y descarta los caducados.

- [ ] Tests:
  - del store: ignora otros usuarios y los caducados;
  - de Hoy: con uno a medias se ve «Tienes un simulacro a medias», y «Reanudar simulacro» lleva a `/exam/A`.
- [ ] Implementar y commit.

### Task 4: verificación en el simulador

- [ ] Empezar, comprobar que no hay pestañas, salir guardando, ver el aviso en Hoy y reanudar. Capturas `p4-*.png`.
