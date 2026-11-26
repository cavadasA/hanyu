# P1 · Onboarding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** una instalación nueva no abre en «Hola de nuevo». Quien se registra pasa por tres pasos (bienvenida, nivel y fecha del examen, diagnóstico opcional) y llega a un Hoy con algo que hacer. Quien ya los completó no los vuelve a ver.

**Architecture:**
- La marca de onboarding completado vive en `user_settings.onboarding_completed_at`. La migración la rellena para los usuarios existentes, así que ninguno ve el onboarding.
- La puerta está en `app/(app)/_layout.tsx`, con una función pura `entryRedirect()` que decide entre `/welcome`, `/sign-in`, `/onboarding` o nada.
- El onboarding es una ruta raíz (`app/onboarding.tsx`), fuera de las pestañas.
- Al terminar llama a `create_study_plan([1, 2])`, que ya existe, envía el diagnóstico si lo hubo y guarda `exam_date` y `onboarding_completed`.

**Tech Stack:** Expo Router 57, React Native, Supabase (Postgres), jest, vitest.

**Spec:** P1 en `docs/AUDITORIA_UX_2026-11.md` y el mensaje del plan maestro del 26-11-2026.

## Global Constraints

- Español de España, con tuteo.
- Sin subagentes, en `master`, commits con `git commit -- <rutas>`.
- El diagnóstico siempre se puede saltar: PRODUCT.md prohíbe obligar a un cuestionario antes del primer valor.
- Sin dependencias nativas nuevas, porque obligarían a regenerar `ios/`. El selector de fecha va en JS.

## Review Focus

- **Sin red al comprobar el onboarding:** la puerta no puede atrapar a un usuario ya existente. Si no se puede leer `user_settings`, se deja pasar, y la última respuesta buena se guarda en el dispositivo.
- **Pulsar dos veces «Empezar» al final:** no debe crear dos mazos. `create_study_plan` ya es idempotente; el botón se desactiva mientras trabaja.
- **Fecha del examen en el pasado o «Aún no tengo fecha»:** los días pasados no se pueden elegir, y «Aún no tengo fecha» guarda `null`.
- **Usuario que cierra sesión y vuelve:** ve «Hola de nuevo», no la bienvenida, porque el dispositivo recuerda que ya tuvo cuenta.
- **El usuario de un dispositivo nuevo que ya completó el onboarding en otro** no lo repite: la marca está en el servidor.

---

### Task 1: columna `onboarding_completed_at` y capa de datos

**Files:**
- Create: `supabase/migrations/2026112616_onboarding_completed.sql`
- Modify: `packages/data/src/repositories/settings.ts`, `packages/data/src/types.ts` (`UserSettings`), `packages/data/src/database.types.ts` (`user_settings`)
- Test: `packages/data/src/repositories/settings.test.ts`, `scripts/migrations-contract.test.js`

**Interfaces:**
- Produces: `UserSettings.onboarding_completed_at: string | null`. `updateSettings({ onboarding_completed: true })` escribe `onboarding_completed_at = now()` en ISO, y `false` lo deja en `null`.

- [ ] Test de contrato: la migración añade la columna (`add column if not exists onboarding_completed_at timestamptz`) y rellena las filas existentes (`update public.user_settings set onboarding_completed_at = coalesce(onboarding_completed_at, created_at)`).
- [ ] Test `settings.test.ts`: `updateSettings({ onboarding_completed: true })` envía a `update` un `onboarding_completed_at` que es una fecha ISO, y `getSettings` devuelve `onboarding_completed_at`, que es `null` si la fila no lo trae.
- [ ] Ver que fallan, implementar, ver que pasan y aplicar la migración en local.
- [ ] Commit `feat(onboarding): marca de onboarding completado en los ajustes`.

### Task 2: puerta de entrada y bienvenida

**Files:**
- Create: `apps/mobile/src/onboarding/entry.ts`, `apps/mobile/app/(auth)/welcome.tsx`
- Modify: `apps/mobile/src/session/SessionProvider.tsx` (expone `knownDevice` y `onboarded`), `apps/mobile/app/(app)/_layout.tsx`, `apps/mobile/app/(auth)/_layout.tsx`
- Test: `apps/mobile/src/onboarding/entry.test.ts`, `apps/mobile/src/screens/auth/welcome.test.tsx`

**Interfaces:**
- Produces: `entryRedirect({ session: boolean, knownDevice: boolean, onboarded: boolean | null }): '/welcome' | '/sign-in' | '/onboarding' | null`. Con `onboarded === null` (desconocido) devuelve `null`, es decir, deja pasar.
- Produces: en `SessionProvider`, `knownDevice: boolean` (AsyncStorage `hanyu:known-device`, que se pone a `1` al ver una sesión) y `onboarded: boolean | null`, con `markOnboarded(): Promise<void>`.

- [ ] Tests de `entryRedirect`:
  - sin sesión en un dispositivo nuevo → `/welcome`;
  - sin sesión en un dispositivo conocido → `/sign-in`;
  - con sesión y `onboarded === false` → `/onboarding`;
  - con sesión y `onboarded` `true` o `null` → `null`.
- [ ] Test de la bienvenida: no contiene «Hola de nuevo»; «Empezar» lleva a `/sign-up` y «Ya tengo cuenta» a `/sign-in`.
- [ ] Implementar y cablear los layouts. El de `(auth)` redirige a `/today` con sesión, como ahora, y la puerta de `(app)` manda a `/onboarding`.
- [ ] Commit `feat(onboarding): bienvenida para instalaciones nuevas y puerta de onboarding`.

### Task 3: selector de fecha en JS

**Files:**
- Create: `apps/mobile/src/ui/CalendarPicker.tsx`
- Test: `apps/mobile/src/ui/CalendarPicker.test.tsx`

**Interfaces:**
- Produces: `CalendarPicker({ value: string | null, onChange(date: string): void, today?: Date })`. Pinta un mes con «‹ ›», con las iniciales L M X J V S D y la semana empezando en lunes. Los días anteriores a `today` están desactivados. Devuelve `YYYY-MM-DD`.

- [ ] Tests:
  - con `today` el 26-11-2026, enseña «noviembre de 2026»;
  - pulsar el día 30 llama a `onChange('2026-11-30')`;
  - el día 25 está desactivado;
  - «Mes siguiente» enseña «diciembre de 2026».
- [ ] Implementar y commit `feat(ui): selector de fecha en calendario`.

### Task 4: flujo de onboarding

**Files:**
- Create: `apps/mobile/src/onboarding/OnboardingFlow.tsx`, `apps/mobile/src/onboarding/DiagnosticStep.tsx` (extraído de `DiagnosticScreen`, que pasa a usarlo), `apps/mobile/app/onboarding.tsx`
- Test: `apps/mobile/src/onboarding/OnboardingFlow.test.tsx`

**Interfaces:**
- Consumes: `getData().flashcards.createStudyPlan([1, 2])`, `getData().flashcards.submitDiagnostic(results)`, `getData().settings.updateSettings({...})` y `markOnboarded()` de Task 2.
- Produces: `DiagnosticStep({ onDone(results: DiagnosticAnswer[]): void })`.

Los pasos y su texto:
1. **Bienvenida:** «Prepara el HSK 2 en español», con tres frases sobre qué hace la app. Botón «Continuar».
2. **Tu punto de partida:** «¿Cuánto chino sabes ya?», con «Empiezo de cero», «Algo de HSK 1» y «Ya sé HSK 1». Después, «¿Cuándo es tu examen?», con `CalendarPicker` y «Aún no tengo fecha». Botón «Continuar», activo cuando hay nivel y una fecha o «Aún no tengo fecha».
3. **Diagnóstico:**
   - Con «Empiezo de cero», el primario es «Empezar a estudiar» y el secundario «Hacer el diagnóstico».
   - Con los otros dos niveles, al revés.
   - Dentro del diagnóstico, «Saltar» termina sin resultados.

Al terminar: `createStudyPlan([1, 2])`, `submitDiagnostic(results)` si hay resultados, `updateSettings({ exam_date, onboarding_completed: true })`, `markOnboarded()` y `router.replace('/today')`. Si algo falla, `ErrorBanner` con «Reintentar».

- [ ] Tests:
  - recorre los tres pasos y, sin diagnóstico, llama a `createStudyPlan([1, 2])`, a `updateSettings` con `{ exam_date: null, onboarding_completed: true }` y a `replace('/today')`;
  - con una fecha elegida, `exam_date` es esa fecha;
  - con «Ya sé HSK 1», el botón primario del paso 3 es «Hacer el diagnóstico»;
  - pulsar «Empezar a estudiar» dos veces llama una sola vez a `createStudyPlan`.
- [ ] Implementar y commit `feat(onboarding): tres pasos al registrarse y plan creado al terminar`.

### Task 5: verificación en el simulador

- [ ] Registrar una cuenta nueva desde una instalación limpia (borrar los datos de la app con `simctl uninstall` y volver a instalar, o borrar la clave `hanyu:known-device`). La bienvenida no dice «Hola de nuevo»; se recorren los tres pasos y Hoy ofrece «Empezar a aprender».
- [ ] Cerrar sesión y volver a entrar: «Hola de nuevo» y sin onboarding.
- [ ] Capturas `p1-*.png` en `docs/auditoria-ux-2026-11/`.
