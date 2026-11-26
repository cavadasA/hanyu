# P2 · Borrar la cuenta, privacidad y términos — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** el usuario puede borrar su cuenta desde Tú, con doble confirmación, y eso borra de verdad sus datos y su usuario de auth. La política de privacidad y los términos se pueden leer desde Tú y desde el registro.

**Architecture:**
- **Borrado:** una Edge Function `delete-account` verifica el JWT del usuario y borra su usuario con `auth.admin.deleteUser`, usando la service role en el servidor. Los datos personales caen en cascada: `profiles` y `exam_attempt` dependen de `auth.users` con `on delete cascade`, y el resto de tablas con `user_id` dependen de `profiles` también en cascada. El contenido generado compartido (`generated_*`) queda con `user_id` a `null`.
- **Cliente:** `account.deleteAccount()` en `packages/data`, y una sección «Cuenta» en Tú.
- **Textos legales:** la fuente es `docs/legal/*.md`; la app los lleva en `src/legal/texts.ts`, y un test exige que sean idénticos.

**Tech Stack:** Supabase Edge Functions (Deno), supabase-js, Expo Router, vitest y jest.

## Global Constraints

- Nunca la service role en el cliente.
- Sin datos personales en los textos legales: marcadores visibles `[RESPONSABLE]`, `[CORREO DE CONTACTO]` y `[DOMICILIO]`, y una nota que pida revisarlos con un profesional antes de publicar.
- Sin pagos ni muro de pago. El modelo de pago queda como pendiente en el informe.
- `supabase-deploy.yml` despliega todas las funciones; incluye ahora `delete-account`, `grade-communicative` y `pronunciation-assess`.

## Review Focus

- **Una petición sin token, con un token caducado o con el de otro usuario:** 401. Sólo se borra el usuario del token.
- **Llamar a la función por accidente** (un POST vacío): exige `{ "confirm": true }` y, si no viene, devuelve 400.
- **Fallo del borrado en el servidor:** la app no cierra la sesión y avisa de que no se ha borrado nada.
- **Una función nueva que no se añade al despliegue:** un test compara las carpetas de `supabase/functions` con los pasos del workflow.
- **El texto legal de la app distinto del de `docs/legal`:** un test los compara.

---

### Task 1: Edge Function `delete-account` y despliegue

**Files:**
- Create: `supabase/functions/delete-account/handler.ts`, `supabase/functions/delete-account/index.ts`, `supabase/functions/delete-account/handler.test.ts`, `scripts/deploy-workflow.test.js`
- Modify: `.github/workflows/supabase-deploy.yml`

**Interfaces:**
- Produces: `handleDeleteAccount(request: Request, deps: { supabase: { auth: { getUser(token), admin: { deleteUser(id) } } } }): Promise<Response>`.

- [ ] Tests:
  - `OPTIONS` → 200 con CORS;
  - `GET` → 405;
  - sin `Authorization` → 401 y no borra;
  - `getUser` sin usuario → 401;
  - sin `confirm: true` → 400 `{ error: 'confirm_required' }`;
  - con todo correcto → `deleteUser('user-1')` y 200 `{ deleted: true }`;
  - si `deleteUser` falla → 500 `{ error: 'delete_failed' }`.
- [ ] Test del workflow: cada carpeta de `supabase/functions` que no empiece por `_` tiene un `supabase functions deploy <nombre>` en `supabase-deploy.yml`.
- [ ] Implementar, añadir los tres pasos al workflow y commit.

### Task 2: `deleteAccount` en la capa de datos

**Files:**
- Create: `packages/data/src/repositories/account.ts`, `packages/data/src/repositories/account.test.ts`
- Modify: `packages/data/src/factory.ts` (`account: { deleteAccount }`)

**Interfaces:**
- Produces: `deleteAccount(client): Promise<void>`. Invoca `delete-account` con `{ confirm: true }` y lanza un error con `userMessage` «No se ha podido borrar la cuenta. No se ha borrado nada; inténtalo de nuevo.» si la función falla.

- [ ] Tests: invoca con el cuerpo correcto; un `error` de `invoke` lanza con ese `userMessage`.
- [ ] Implementar y commit, junto con la Task 3.

### Task 3: «Eliminar cuenta» en Tú

**Files:**
- Modify: `apps/mobile/src/screens/YouScreen.tsx`, `apps/mobile/src/screens/YouScreen.test.tsx`, `apps/mobile/src/session/SessionProvider.tsx` (`forgetDevice()`)

**Interfaces:**
- Consumes: `getData().account.deleteAccount()`, `signOut()`.

Las dos confirmaciones, con este texto:
1. «¿Eliminar tu cuenta?» / «Se borrarán tu progreso, tus mazos, tus repasos y tus simulacros. No se puede deshacer.», con los botones «Cancelar» y «Continuar».
2. «Última confirmación» / «Tu cuenta y todos tus datos se borrarán ahora.», con los botones «Cancelar» y «Eliminar mi cuenta» (estilo destructivo).

Tras borrar se olvida el dispositivo, para que vuelva la bienvenida, y se cierra la sesión.

- [ ] Tests:
  - al pulsar «Eliminar cuenta», `Alert.alert` se llama con el primer título; al confirmar, con el segundo; al confirmar el segundo, se llama a `deleteAccount` y después a `signOut`;
  - «Cancelar» en cualquiera de los dos pasos no borra;
  - si falla, se ve el error y no se llama a `signOut`.
- [ ] Implementar y commit.

### Task 4: privacidad y términos

**Files:**
- Create: `docs/legal/privacidad.md`, `docs/legal/terminos.md`, `apps/mobile/src/legal/texts.ts`, `apps/mobile/src/legal/LegalScreen.tsx`, `apps/mobile/app/legal/[doc].tsx`, `apps/mobile/src/legal/legal.test.tsx`
- Modify: `apps/mobile/src/screens/YouScreen.tsx` (sección «Legal») y `apps/mobile/app/(auth)/sign-up.tsx` (aviso con enlaces)

**Interfaces:**
- Produces: `LEGAL_TEXTS: Record<'privacidad' | 'terminos', string>` y la ruta `/legal/privacidad` o `/legal/terminos`, accesible sin sesión.

- [ ] Tests:
  - `LEGAL_TEXTS.privacidad` es idéntico a `docs/legal/privacidad.md`, y lo mismo con los términos;
  - los dos contienen `[RESPONSABLE]` y la nota de revisión profesional;
  - `LegalScreen` pinta los títulos `#`;
  - Tú tiene «Política de privacidad» y «Términos de uso»;
  - el registro enlaza a ambos.
- [ ] Implementar y commit.

### Task 5: verificación en el simulador

- [ ] Tú → «Eliminar cuenta» con la cuenta de prueba del onboarding: las dos confirmaciones, la bienvenida y, en la base local, que no quedan filas del usuario.
- [ ] Capturas `p2-*.png`.
