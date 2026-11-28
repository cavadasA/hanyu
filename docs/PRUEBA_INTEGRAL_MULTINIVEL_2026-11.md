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
- **Lo más importante que queda requiere tu decisión, porque es de producto o legal:**
  1. Quien el diagnóstico ubica en HSK 2 o 3 no tiene por sabido el vocabulario de los niveles de abajo. Una lectura le dice «conoces el 7 %» y el examen de HSK 3 sale «preparado al 2 %».
  2. Los **Términos de uso** siguen diciendo «app para preparar el examen HSK 2».
  3. En Hoy no se ve de qué nivel es la unidad, y 37 títulos de unidad se repiten entre niveles.
  4. Expresión no está en el plan de Hoy, y «Simulacro» aparece el primero en Práctica y en Ejercicios también para quien sólo quiere aprender.
- **Pendiente del Plan 19:** cada unidad tiene un solo ejercicio.
- **Se ha verificado:**
  - `npm test` en la raíz sale con 0;
  - las pruebas SQL (`scripts/run-supabase-tests.js`) pasan contra la base local.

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

## Pendientes, por gravedad

### Grave

Ninguno.

### Media

1. **El vocabulario de los niveles inferiores no cuenta como sabido al ubicarse con el diagnóstico.** *Decisión de producto.*
   - Lo que se ve:
     - quien empieza en HSK 2 ve «conoces el 7 %» en una lectura de HSK 2 (`r2-05`);
     - en HSK 3, el examen sale «preparado al 2 %» (18 de 1009 palabras; `r3-11`).
   - Por qué: el diagnóstico sólo suspende las palabras que preguntó, no el resto del nivel superado.
   - Propuesta: al ubicar en el nivel N, dar por conocidas (suspendidas) las palabras de los niveles por debajo de N, o al menos contarlas en la cobertura de lecturas y en la preparación del examen.
2. **Términos de uso con HSK 2 fijo:** «app para preparar el examen HSK 2» y «los simulacros siguen el formato del HSK 2» (`apps/mobile/src/legal/texts.ts`; `r7-01`). Es texto legal: no lo he tocado. *Decisión tuya.*
3. **Una sola actividad por unidad.** Cada unidad tiene un ejercicio. Está pendiente del Plan 19.

### Menor

1. **Ritmo de examen frente a tamaño de sesión.** Hoy dice «Ritmo de examen: 30 al día» pero el plan ofrece «20 palabras nuevas». La sesión está limitada por `session_size = 20`, y el resto sale en una segunda sesión. Propuesta: aclarar el texto, o que el ritmo suba el tamaño de esa sesión.
2. **Redondeo en Progreso.** «Te falta 1 palabra asentada» convive con «Cobertura del vocabulario 80 % (239 de 300)»: el 79,7 % se redondea a 80 % (`r5-01`). Propuesta: no redondear hacia arriba al umbral, o mostrar «239 de 240».
3. **«Has llegado al último nivel disponible»** en Progreso, para quien el diagnóstico acaba de ubicar en HSK 3 (`r3-11`). Es cierto, pero suena a meta cumplida.
4. **El diagnóstico sigue preguntando** en HSK 2 cuando ya no puede superar el nivel (dos «no» de seis).
5. **Simulacros a medias de dos niveles.** Con un intento de HSK 1 a medias, «Simulacro» abre en HSK 3 (el nivel del examen) sin avisar del otro intento. Sólo se ve al tocar HSK 1.
6. **Trazos perdidos.** En 书写 a mano se pierden los primeros trazos si el lienzo (WebView) aún está cargando.
7. **Pantalla de ejemplo al reanudar.** Durante 1 s sale «Ahora: ejemplo» antes de retomar la pregunta.
8. **Aviso de LogBox** «Open debugger to view warnings» durante el simulacro. Es de desarrollo y el log del sistema no da detalle.
9. **Cambios sin confirmación.** «Quitar la fecha» y «Aprender» se aplican sin pedir confirmación; bajar de nivel sí la pide. Es coherente, porque no se pierde nada, pero lo anoto.

### Propuestas de producto (decisión tuya; no implementadas)

1. **Nivel en las unidades de Hoy.** Hoy no dice de qué nivel es la unidad, y 37 títulos se repiten entre niveles (方位名词, 后缀, 主语…). Propuesta: «HSK 3 · 方位名词».
2. **Expresión en el plan.** Expresión no figura en el plan de Hoy, que tiene 3 bloques: repasos y palabras, lectura y ejercicios.
3. **Simulacro para quien sólo aprende.** «Simulacro» aparece el primero en Práctica (`r1-11`), y Ejercicios muestra «Simulacro completo», también a quien sólo quiere aprender. Propuesta: bajarlo o esconderlo si `goal = learn`.
4. **Ritmo con examen del mismo nivel.** Con el examen del mismo nivel que el actual no se muestra ningún ritmo. Podría indicar si da tiempo a terminar el nivel antes de la fecha.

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
