# Prueba integral multinivel — noviembre de 2026

Fecha: 28-11-2026. Recorrido de punta a punta de la app móvil (Expo 57) tras la reorientación a «chino en español por niveles HSK 1 → 2 → 3» (planes 15–20 de `docs/PLAN_MAESTRO_MULTINIVEL.md`). Simulador iOS contra un Supabase **local** en Docker; el proyecto remoto está pausado y no se ha tocado.

Prueba anterior, sólo de HSK 2: `docs/PRUEBA_INTEGRAL_2026-11.md`. Capturas de esta: `docs/prueba-multinivel-2026-11/` (900 px de alto como máximo). Cada captura se cita por su nombre de fichero.

## Resumen

- **Las ocho rutas se recorrieron en la app.** Funcionan:
  - empezar de cero en HSK 1;
  - el diagnóstico, que ubica en HSK 2 y en HSK 3;
  - el objetivo de examen con fecha y el ritmo de examen;
  - los simulacros de los tres niveles, con reanudación tras cerrar la app;
  - la subida de nivel con su aviso y su mazo nuevo;
  - «Tu objetivo» en Tú;
  - borrar la cuenta.

  **No se ha encontrado nada grave.**
- **Cinco bugs corregidos**, cada uno con su prueba, que falla antes del arreglo, y su commit:
  - 3 de datos o SQL: el «conoces el X %» de las lecturas, las tarjetas nuevas infladas por el diagnóstico (dos sitios) y el catálogo de mazos;
  - 1 de la pantalla de ejercicios.
  Ver «Bugs corregidos».
- **Segunda tanda (misma tarde): todo lo pendiente quedó resuelto.** Primero se propuso un arreglo para cada pendiente y el usuario aceptó todos. Cada uno lleva su commit y su prueba. Ver «Arreglos de la segunda tanda».
  - **Ubicación:** quien empieza en HSK 2 o 3 tiene por sabido el vocabulario de los niveles de abajo. La lectura de HSK 2 pasa del 7 % al 79 % de palabras conocidas.
  - **Términos de uso:** describen la app de HSK 1 a HSK 3.
  - **Ritmo de examen:**
    - la sesión de palabras nuevas llega al ritmo (30);
    - con fecha de examen, Hoy dice siempre si da tiempo.
  - **Progreso:** redondea hacia abajo y, en el último nivel, dice lo que falta para dominarlo.
  - **Diagnóstico:** corta el nivel en cuanto ya no se puede superar.
  - **Simulacro:**
    - abre en el intento a medias, aunque sea de otro nivel;
    - el lienzo no admite trazos hasta estar listo.
  - **Hoy:**
    - dice el nivel de la unidad;
    - ofrece Expresión como bloque opcional.
  - **Simulacro para quien sólo aprende:** pasa al final de Práctica y desaparece de Ejercicios.
  - **Ejercicios por unidad:** otra sesión los amplió a 3 o más en cada unidad.
- **No era un fallo:** el «Ahora: ejemplo» de 1 s al reanudar. Era el ejemplo de la parte 2 de 听力, que va justo antes de la pregunta 11.
- **No reproducido:** el aviso de LogBox.
- **Se ha verificado:**
  - `npm test` en la raíz sale con 0;
  - las pruebas SQL (`scripts/run-supabase-tests.js`) pasan contra la base local;
  - los arreglos de la segunda tanda, en la app (capturas `v-*`).

## Entorno

| Pieza | Estado |
|---|---|
| Supabase CLI | `npx -y supabase@3.4.0`, con `supabase/config.jsonc` local (puertos 563xx, sin commitear) |
| Base de datos | `db reset`: todas las migraciones hasta `2026112710_exam_levels` y `seed.sql`, sin errores. Después, `2026112801_deck_catalog_levels` y `2026112802_dashboard_suspended`, de esta prueba |
| Datos | 300/203/506 palabras, 48/48/48 lecturas, 49/59/57 puntos de gramática, 45/56/57 unidades, 16/24/17 tareas comunicativas, 3 formas de simulacro por nivel (9), 3 plantillas de mazo por nivel |
| Storage | `sync-media` subió 1674 ficheros. Las 1674 rutas que citan las lecturas y las formas responden 200 |
| Edge Functions | `supabase functions serve`. Las de IA responden 503 `not_configured` (no hay claves) |
| App | Metro (8081) con `apps/mobile/.env.local` apuntando al local. El `Hanyu.app` del 18 Pro se instaló también en el 18 Pro Max |
| Simuladores | iPhone 18 Pro (iOS 27.2) al principio; iPhone 18 Pro Max (iOS 27.2, es-ES) desde las 16:00 (ver «Incidencias del entorno») |
| Cuentas | Una registrada desde la app (`pm.registro@`) y cinco por API admin (`pm.cero@`, `pm.diag@`, `pm.examen@`, `pm.subida@`, `pm.borrar@`), todas en `hanyu.test`. Credenciales en `supabase/seed-test-user.md` (gitignorado) |

### Incidencias del entorno (no son de la app)

- **Simulador compartido.** A las 15:59 otra sesión abrió Trakker en el iPhone 18 Pro mientras yo escribía a mano en Expresión; los últimos trazos cayeron en esa app. Para no pisarnos seguí en un segundo simulador, el 18 Pro Max, con el mismo binario.
- **Supabase parado desde fuera.** A las 16:00 los contenedores `supabase_*_hanyu` se pararon con código 137 y `functions serve` murió; la app decía «Sin conexión». Se relanzó con `supabase start` (los datos siguen en el volumen) y `functions serve`.
- **Texto en el simulador.** La acción `text` de la herramienta no pega en este simulador. Se escribió con `xcrun simctl pbcopy` (con `LANG=en_US.UTF-8`, si no el chino se corrompe), mantener pulsado y «Paste».

## Bugs corregidos (commit aparte, con test)

| Commit | Qué fallaba | Arreglo | Prueba que fallaba antes |
|---|---|---|---|
| `333828c` fix(lecturas) | Un usuario recién registrado veía en Hoy «conoces el 100 %» de la lectura. Las 300 tarjetas del mazo recién creado, aún sin presentar, contaban como «en estudio» | `statusTokens` sólo cuenta como «en estudio» una tarjeta ya presentada (`stability` no nula). Lo suspendido por el diagnóstico cuenta como conocido | `packages/data/src/repositories/readings.test.ts` (2 casos) |
| `c099b52` fix(ejercicios) | La unidad decía «1 ejercicios». Al acertar con pista, la corrección mostraba el diagnóstico de «incorrecta» | Singular o plural según el número. El diagnóstico sólo sale cuando la respuesta está mal | `apps/mobile/src/screens/ExercisesScreen.test.tsx` (2 casos) |
| `9ea7d9e` fix(tarjetas) | Quien el diagnóstico ubica en HSK 3 tiene un mazo de 506 tarjetas, pero «Estado de las tarjetas» decía «nuevas 518». Las palabras dadas por sabidas (suspendidas), algunas de HSK 1 y 2, contaban como nuevas | `getFlashcardStats` excluye lo suspendido | `packages/data/src/repositories/flashcard-stats.test.ts` |
| `de7b699` fix(mazos) | El catálogo de mazos describía HSK 1 como «la base que el HSK 2 da por sabida» y HSK 3 como «para cuando termines el 2» | Migración `2026112801_deck_catalog_levels`: cada mazo se describe solo. También se corrigen los mazos de usuario que copiaron la descripción de la plantilla | `supabase/tests/deck_catalog_levels.sql` |
| `af793e4` fix(tarjetas) | Tras `9ea7d9e`, Hoy y Progreso seguían diciendo «nuevas 812», porque leen la RPC `get_dashboard`, que tenía el mismo fallo | Migración `2026112802_dashboard_suspended`: `get_dashboard` con `and not suspended` en `by_status`. En la app pasa a «nuevas 794» | `supabase/tests/dashboard_suspended.sql` |

Las dos pruebas SQL se añadieron a `scripts/run-supabase-tests.js`. Pasan con `SUPABASE_TEST_DATABASE_URL` apuntando a la base local.

## Qué funciona, por ruta

### R1 · Desde cero, sólo aprender (`pm.registro`, registrada desde la app)

- **Onboarding de 4 pasos** (`r1-01`…`r1-04`): bienvenida, «Empiezo de cero», «Para aprender» y plan listo.
  - BD: `current_level 1`, `goal learn`, mazo HSK 1 de 300 tarjetas.
  - Hoy no muestra simulacro (`r1-05`, `r1-06`).
- **Hoy en HSK 1:**
  - repasos, «10 palabras nuevas · 方位名词 Palabras de lugar 0/6», lectura y ejercicios;
  - 3 bloques en la racha.
- **Sesión de tarjetas:** 13 tarjetas, 10 de ellas nuevas (`r1-07`). Sale el resumen (`r1-08`) y Hoy se refresca al volver.
- **Lectura HSK 1 «大卫来中国了»:**
  - el pinyin está activado y aparece «conoces el 10 %» (`r1-09`, ya con `333828c`);
  - las palabras se colorean según lo que sabes (`r1-10`);
  - el audio neuronal se sirve desde Storage (206).
- **Expresión HSK 1** (`r1-12`):
  - escritura a mano de 上, 下, 以 (con pistas), 可 y 后, todas reconocidas;
  - tarea comunicativa (`r1-13`): el pegado en chino funciona y responde «Sin corregir: la corrección no está activada», con la respuesta modelo.
- **Ejercicios** (`r1-14`, `r1-15`): en la unidad 方位名词, 同学们在学校___吃午饭 → 里 da «Correcto», con su explicación.

### R2 · «Ya sé algo»: el diagnóstico ubica en HSK 2 (`pm.diag`)

- **Diagnóstico:**
  - HSK 1 con 6/6 «ya la sé» (`r2-01`);
  - HSK 2 con 1/6 (`r2-02`);
  - resultado «Empiezas en HSK 2» (`r2-03`).
- **BD:**
  - `current_level 2`;
  - mazo «HSK 2» de 203 tarjetas;
  - 7 palabras suspendidas: 6 de HSK 1 y 1 de HSK 2.
- **Hoy en HSK 2** (`r2-04`): unidad 后缀 «Sufijos», 10 palabras nuevas y una lectura de HSK 2 (`r2-05`).

### R3 · Examen de HSK 3 con fecha (`pm.examen`)

- **Diagnóstico y objetivo:**
  - 18 veces «ya la sé» → HSK 3;
  - objetivo examen, con HSK 3 preseleccionado y fecha 19-12-2026 (`r3-01`, `r3-02`).
- **Hoy en HSK 3** (`r3-03`): unidad 方位名词 0/9, lectura y tarjeta «Simulacro · Tu examen de HSK 3: 19 de diciembre de 2026».
- **Ritmo de examen** (`r3-12`):
  - con el nivel actual bajado a HSK 1, Hoy dice «Ritmo de examen: 30 al día, el máximo. Aun así no da tiempo a ver todo HSK 3 antes del 19 de diciembre de 2026»;
  - con `exam_level = current_level` no se muestra ritmo, porque el ritmo sólo acelera si el examen es de un nivel superior.
- **Simulacro HSK 3 completo, forma A, 78 min** (`r3-04`):
  - **听力 completo:** las 30 preguntas, con audio.
  - **Reanudación:** se cerró la app a mitad (reloj en 13:34). Al volver:
    - Hoy muestra «Tienes un simulacro a medias» (`r3-05`);
    - las respuestas se conservan (`r3-06`);
    - el reloj sigue corriendo;
    - el audio retoma la pregunta 11.
  - **Fin de 听力:** hoja de respuestas (`r3-07`) y «Pasar a 阅读». Después, 阅读 (`r3-08`) y «Terminar 阅读».
  - **书写 1 a mano:** 山 reconocido, «Escrito: 山» (`r3-09`).
  - **Entrega:** 13 %, con 听力 6/30, 阅读 2/30 y 书写 1/10, y «La parte que más te arrastra» (`r3-10`).
- **Progreso** (`r3-11`):
  - «Tu nivel: HSK 3»;
  - examen HSK 3 del 19-12, preparado al 2 %;
  - «Simulacro HSK 3: último 13 %».
- **Rotación:** la siguiente forma propuesta es la B.

### R4 · Simulacros HSK 1 y HSK 2

- **HSK 1, forma A:**
  - preguntas con imágenes; las opciones llevan pinyin, como corresponde a HSK 1; no hay 书写;
  - «terminar antes» con el reloj adelantado → hoja de respuestas (`r4-01`) → 阅读 (`r4-02`) → Entregar → 5 % (`r4-03`);
  - las respuestas llegan a `exam_attempt`.
- **HSK 2, forma A:** 听力 → hoja de respuestas → 阅读 → 书写 (radicales) → Entregar → 5 % (`r4-04`).

### R5 · Subida de nivel (`pm.subida`, con datos sembrados)

- **Datos sembrados:** 239 de 300 palabras de HSK 1 asentadas (estabilidad ≥ 21) y toda la gramática (49/49). El umbral es el 80 %, 240 palabras.
- **Progreso** (`r5-01`): «Para pasar a HSK 2 te falta 1 palabra asentada».
- **Con una palabra más**, Hoy muestra «Has subido a HSK 2… Ya tienes el mazo de HSK 2» (`r5-02`):
  - BD: `current_level 2`, mazos HSK 1 (300) y HSK 2 (203);
  - «Entendido» → `level_up_pending false`;
  - la etiqueta pasa a HSK 2 y la unidad, a 后缀 de HSK 2 (`r5-03`);
  - lectura propuesta de HSK 2: 下雨的早上 (`r5-04`).

### R6 · Tú → «Tu objetivo», cuenta y textos legales

- **Política de privacidad:** se abre (`r6-01`). Es el borrador con los huecos [RESPONSABLE]…
- **Bajar el nivel** de HSK 3 a HSK 1: pide confirmación, «¿Volver a HSK 1?» (`r6-02`, `r6-03`). Hoy pasa a HSK 1 con el ritmo de examen.
- **Quitar la fecha** (`r6-04`): BD `exam_date null`.
- **Cambiar a «Aprender»** (`r6-05`):
  - BD `goal learn`, con `exam_level` y `exam_date` a null;
  - Hoy queda sin simulacro ni ritmo (`r6-06`).
- **Eliminar cuenta** (`pm.borrar`):
  - pide confirmación doble: «¿Eliminar tu cuenta?…» (`r6-07`) y después «Última confirmación»;
  - la app vuelve a la bienvenida (`r6-08`);
  - en la BD quedan 0 filas para ese usuario en `auth.users`, `user_settings`, `decks` y `learner_skill_state`.

### R7 · Restos de «HSK 2» fijo

- **Interfaz:** el grep sólo encuentra el filtro «HSK 2» de Palabras, que es legítimo, y los textos legales (ver «Pendientes»).
- **Catálogo de mazos:** corregido en `de7b699`.
- **Contenido** (lecturas, unidades, gramática, formas): no tiene menciones sueltas a «HSK 2».

### R8 · Coherencia entre niveles

- **Títulos en español:** ninguno sin traducir en 144 lecturas, 158 unidades y 165 puntos de gramática.
- **Contenido por nivel:**
  - cada nivel trae sus formas de simulacro, sus tareas comunicativas y su plantilla de mazo;
  - el selector de nivel del simulacro marca el nivel del examen.

## Pendientes de la primera pasada (resueltos en la segunda tanda)

Ninguno era grave. Lo que quedaba, de más a menos importante, y cómo se resolvió:

| Pendiente | Gravedad | Resolución |
|---|---|---|
| Al ubicarse con el diagnóstico, el vocabulario de los niveles de abajo no contaba como sabido: «conoces el 7 %» en una lectura de HSK 2 (`r2-05`) y examen de HSK 3 «preparado al 2 %» (`r3-11`) | Media | `47ce526` |
| Términos de uso con «HSK 2» fijo (`r7-01`) | Media | `29c4934` |
| Un solo ejercicio por unidad (Plan 19) | Media | Otra sesión: `2fef841`, `7b59aa6`, `65283a2`, `b17f67e`, `c494142` |
| «Ritmo de examen: 30 al día» con una sesión de «20 palabras nuevas» | Menor | `845f0bd` |
| «Te falta 1 palabra» junto a «Cobertura 80 %» (`r5-01`) | Menor | `c8793c6`, `9abd9e6` |
| «Has llegado al último nivel disponible» a quien acaba de empezar en HSK 3 | Menor | `61e0c5c` |
| El diagnóstico seguía preguntando cuando ya no se podía superar el nivel | Menor | `7a56aec` |
| «Simulacro» abría en el nivel del examen sin avisar del intento a medias de otro nivel | Menor | `aad1713` |
| Se perdían los primeros trazos de 书写 mientras cargaba el lienzo | Menor | `1b249d6` |
| 1 s de «Ahora: ejemplo» al reanudar | Menor | No era un fallo: era el ejemplo de la parte 2 (ver abajo) |
| Aviso de LogBox durante el simulacro | Menor | No reproducido (ver abajo) |
| «Quitar la fecha» y «Aprender» se aplican sin confirmación | Menor | Se deja así: no se pierde nada |
| Hoy no decía de qué nivel es la unidad, y 37 títulos se repiten | Propuesta | `04f8d25` |
| Expresión no salía en Hoy | Propuesta | `8122d69` |
| «Simulacro» el primero en Práctica y en Ejercicios también para quien sólo aprende | Propuesta | `a25e86f` |
| Con el examen del mismo nivel que el actual, Hoy no decía nada del ritmo | Propuesta | `9f7af52` |

## Arreglos de la segunda tanda

| Commit | Qué cambia | Prueba |
|---|---|---|
| `47ce526` fix(ubicacion) | La RPC `mark_lower_levels_known(n)` da por sabidas (suspendidas, sin tarjeta) las palabras de HSK < n que no están en estudio. El onboarding la llama al empezar en HSK 2 o 3, sea por diagnóstico o eligiendo nivel. La migración `2026112803` la aplica una vez a quien ya empezó arriba | `supabase/tests/placement_lower_levels.sql`, `flashcards.test.ts`, `OnboardingFlow.test.tsx` |
| `29c4934` fix(legal) | Cambian dos frases en `docs/legal/terminos.md` y en la copia de la app: «app para aprender chino en español, de HSK 1 a HSK 3, y preparar el examen HSK de esos niveles» y «formato del HSK 3.0 (niveles 1 a 3)» | `legal.test.tsx` |
| `845f0bd` fix(ritmo) | `build_review_queue_mode('learn')` da tantas nuevas como pide el ritmo aunque pase de `session_size`. Con límite explícito, manda el límite (migración `2026112804`) | `supabase/tests/exam_pace_session.sql` |
| `9f7af52` feat(ritmo) | `examPace` también cuenta el examen del nivel actual. Hoy dice «Con tu ritmo de N al día te da tiempo a ver todo HSK n antes del …» cuando basta el ajuste | `level.test.ts`, `plan.test.ts`, `TodayScreen.test.tsx` |
| `c8793c6`, `9abd9e6` fix(progreso) | La cobertura y la preparación del examen se redondean hacia abajo (79,7 % → 79 %) | `mastery.test.ts`, `level.test.ts` (domain y data) |
| `61e0c5c` fix(progreso) | En el último nivel: «HSK 3 es el último nivel de la app. Para dominarlo te faltan …», y «Has dominado HSK 3…» al cumplir el umbral | `LevelProgressCard.test.tsx` |
| `7a56aec` fix(diagnostico) | El nivel termina en cuanto los «no» superan los que deja el aprobado (2 de 6) | `level.test.ts`, `OnboardingFlow.test.tsx` |
| `aad1713` fix(simulacro) | Sin nivel en la ruta, manda el simulacro a medias: su nivel y su forma | `examModel.test.ts` |
| `1b249d6` fix(escritura) | El lienzo avisa al estar listo y, hasta entonces, lo tapa «Preparando el lienzo…» | `CharacterWriting.test.tsx` |
| `04f8d25` feat(hoy) | La unidad del día se presenta como «HSK 3 · 方位名词» | `plan.test.ts`, `TodayScreen.test.tsx` |
| `8122d69` feat(hoy) | Tras el plan: «Si te sobra tiempo · Expresión», que no cuenta para la racha y abre Práctica → Expresión | `TodayScreen.test.tsx` |
| `a25e86f` feat(practica) | Con `goal = learn`, el Simulacro va al final de Práctica y Ejercicios no lo ofrece. Con examen, todo sigue igual | `PracticeHomeScreen.test.tsx`, `ExercisesScreen.test.tsx` |

Todas las pruebas de la tabla fallaban antes de su arreglo. Las migraciones `2026112803` y `2026112804` sólo están aplicadas en el Supabase local.

### Verificado en la app

- **`v-01`, pm.diag (ubicado en HSK 2):**
  - la lectura de HSK 2 pasa de «conoces el 7 %» a «79 % conocidas»;
  - la unidad sale como «HSK 2 · 后缀».
- **`v-02`, pm.diag (objetivo «aprender»):** el Simulacro va el último en Práctica.
- **`v-03`, pm.examen (examen de HSK 3, intento de HSK 1 a medias):** «Simulacro» abre «Simulacro HSK 1 · forma B» con «Reanudar».
- **`v-04`, pm.examen en HSK 1 con examen de HSK 3 el 19-12:**
  - «30 palabras nuevas» con «Ritmo de examen: 30 al día, el máximo…»;
  - la unidad sale como «HSK 1 · 方位名词».
- **`v-05`:** el bloque «Si te sobra tiempo · Expresión» tras el plan.
- **`v-06`, pm.examen en HSK 3 con examen de HSK 3 el 1-6-2027:** «Con tu ritmo de 10 al día te da tiempo a ver todo HSK 3 antes del 1 de junio de 2027».
- **`v-07`, Progreso:** «HSK 3 es el último nivel de la app. Para dominarlo te faltan 399 palabras asentadas y 57 puntos de gramática».

Sólo se probaron con jest, no en la app: el corte del diagnóstico, el lienzo tapado mientras carga y los Términos.

### Lo que no era un fallo y lo que no se reprodujo

- **«Ahora: ejemplo» al reanudar.** En la forma A de HSK 3, la pregunta 10 termina hacia los 245 s y la 11 empieza a los 299 s. Entre medias suenan las instrucciones y el ejemplo de la parte 2. La prueba reanudó justo ahí, así que la pantalla decía lo correcto.
- **Aviso de LogBox.** No apareció en un simulacro de HSK 1 de la segunda tanda. Tampoco se pudo leer su detalle:
  - el Metro en marcha lo arrancó otra sesión y su consola no es accesible;
  - el proxy de CDP de Metro (`/inspector/debug`) acepta la conexión, pero no responde;
  - el log del sistema no recoge los `console.warn` de JS.

  Queda por mirar con el depurador de Expo la próxima vez que salga.

### Para tener en cuenta

- **Cambiar de nivel desde Tú no da por sabidos los niveles de abajo; sólo lo hace el onboarding.** A propósito: quien sube de nivel ya tiene su mazo y su estudio.
- **Quien ya tiene en estudio palabras de un nivel inferior conserva su estado.** Le pasa, por ejemplo, a quien bajó a HSK 1 y recibió su mazo. Así, pm.examen sigue «preparado al 1 %» tras pasar a HSK 3, porque 294 palabras de HSK 1 están en su mazo como nuevas.

## No se pudo probar

- **Micrófono y pronunciación:** el simulador no tiene entrada de audio.
- **Recuperar la contraseña:** necesita correo saliente. El Inbucket local no se revisó.
- **Corrección con IA** de expresión y tareas: no hay claves y las funciones responden 503 `not_configured`. La app lo explica bien.
- **Frase de 造句 (书写 2) en HSK 3:** el campo no ofrecía «Pegar» y la acción de escribir no funciona en este simulador.
- **Gesto de volver desde el borde.**

## Cómo reproducir

```bash
npx -y supabase@3.4.0 start          # con supabase/config.jsonc local (puertos 563xx)
npx -y supabase@3.4.0 db reset
SUPABASE_URL=http://127.0.0.1:56321 SUPABASE_SERVICE_ROLE_KEY=<service_role local> node scripts/sync-media.js
npx -y supabase@3.4.0 functions serve
SUPABASE_TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:56322/postgres node scripts/run-supabase-tests.js
```

1. Crear `apps/mobile/.env.local` con la URL local y la anon key local, y arrancar Metro con `npx expo start`.
2. **Cuentas.** Crear las cuentas de prueba con la API admin local. El onboarding de las que no pasan por la app se completa por SQL.
3. **Subida de nivel.** Sembrar `learner_skill_state` con estabilidad ≥ 21 en el 80 % de las palabras del nivel menos una, más la gramática completa, y repasar una palabra.
4. **Simulacros.** Para «terminar antes» sin esperar, adelantar `phase_start` y `started_at` de la clave `hanyu.exam-progress.<uid>.<nivel>.<forma>`. Está en el `manifest.json` de `RCTAsyncLocalStorage_V1` del contenedor de la app.
