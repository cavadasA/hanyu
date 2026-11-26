# Auditoría de flujos y UX de la app móvil — noviembre de 2026

Fecha: 26-11-2026. Recorrido de la app móvil (Expo 57) en el simulador iPhone 18 Pro (iOS 27), contra el Supabase **local** en Docker. Esta vez no se buscaban fallos funcionales, que ya cubrió [la prueba integral](PRUEBA_INTEGRAL_2026-11.md). Se miró la app como un producto que se va a vender: qué entiende quien la abre por primera vez, qué caminos llevan a sitios equivocados o a ninguna parte, qué textos confunden y qué haría que alguien que paga la abandone.

Capturas en `docs/auditoria-ux-2026-11/`, a 900 px de alto como máximo. Las que empiezan por `v` son de después de los arreglos.

## Resumen ejecutivo

Por debajo hay mucho producto: FSRS, lecturas con audio frase a frase, 165 puntos de gramática y un simulacro HSK 2 completo. Pero la primera hora de uso no lo deja ver, y faltan piezas que una tienda y un cliente de pago dan por hechas.

**Los cinco problemas que más frenarían la venta:**

1. **No había primera experiencia** (**implementado**, P1).
   - Quien instala la app ve «Hola de nuevo», una pantalla de entrada para quien ya tiene cuenta.
   - Tras registrarse cae en Hoy con 4 de los 6 bloques en gris, «0 días de racha» y una instrucción en texto, sin botón: «Añade un mazo en Biblioteca → Mazos».
   - Nadie le pregunta su nivel, su objetivo ni la fecha del examen.
   - El diagnóstico existe (`/diagnostic`), pero sólo se llega a él desde un estado vacío de Repasos.
   - Ver H1, H2 y P1.
2. **Faltaban los requisitos de venta** (borrado de cuenta y textos legales **implementados**, P2; el modelo de pago sigue **pendiente de decisión**).
   - No se puede borrar la cuenta desde la app. Apple lo exige a toda app que permita crear cuentas (guía 5.1.1(v)).
   - No hay política de privacidad ni términos.
   - No hay modelo de pago, ni pantalla de suscripción, ni «Restaurar compras».
   - Ver H25 y P2.
3. **Hoy llevaba a un callejón sin salida** (bloqueante, **corregido** en `87559cc`).
   - «Empezar ejercicios» desde Hoy dejaba la pestaña Práctica atrapada en Ejercicios: sin volver, sin gesto y sin que tocar la pestaña sirviera de nada.
   - Lecturas, Errores y Expresión dejaban de ser alcanzables hasta terminar los 8 ejercicios o cerrar la app.
   - Ver H6.
4. **El simulacro, la función estrella, estaba escondido y se abandonaba con un toque** (**implementado**, P3 y P4).
   - No aparece en el índice de Práctica: va dentro de Ejercicios, como segunda tarjeta.
   - En Hoy, «Práctica de examen» está en gris hasta que se escribe una fecha a mano en Tú.
   - Durante los 51 minutos la barra de pestañas sigue visible: tocar «Hoy» saca del examen sin aviso, y Hoy no ofrece volver.
   - Ver H16, H17 y P4.
5. **La app no hablaba español del todo y le hablaba al cliente con jerga interna** (en parte **corregido**).
   - 13 de las palabras más frecuentes de HSK 1 y 2 (面, 和, 会, 点, 打…) enseñaban su glosa en inglés.
   - El catálogo de mazos estaba en inglés.
   - Progreso hablaba de «repasos anteriores a la migración» y de «cola de consolidación».
   - Los títulos de unidades, gramática y lecturas sólo estaban en chino (方位名词, 时间副词 2.7.3 · 副词); ahora llevan su título en español debajo (**implementado**, P5).
   - Ver H8, H9, H21 y P5.

**Después de la auditoría se implementaron las propuestas P1–P7** (sección «Estado de las propuestas»). **Corregido en la auditoría:** 9 errores claros, cada uno con un test que fallaba antes y su propio commit (tabla en «Lo corregido»). `npm test` en la raíz: exit 0. Pasan los tipos, vitest y jest; pgTAP se omite porque no hay `SUPABASE_TEST_DATABASE_URL`.

## Cómo se hizo

| Recorrido | Qué se hizo |
|---|---|
| Usuario nuevo | Registro desde la app (credenciales en `supabase/seed-test-user.md`, gitignorado). Primera pantalla, Hoy, añadir un mazo, primera sesión de Aprender, ejercicios, lecturas, Expresión y primer simulacro |
| Usuario con días de uso | El usuario de prueba, con unas semanas de uso sembradas sólo en la base local: racha de 10 días, 102 tarjetas en repaso y 14 vencidas. Se miraron Hoy, Repasos, Progreso, Tú y cerrar sesión |
| Caminos de error | Registro con campos vacíos, sin red (gateway `supabase_kong_hanyu` parado), salir a mitad de una sesión de tarjetas, de ejercicios y del simulacro, cerrar la app a mitad de los ejercicios |

**Limitaciones:**
- El teclado del simulador no acepta texto desde el Mac, así que el texto se pegó con `simctl pbcopy`. Por eso no se probó a fondo la escritura en chino de las tareas comunicativas.
- La pronunciación, la recuperación de contraseña y la corrección con IA siguen sin poder probarse, igual que en la prueba integral.
- El aviso azul «Refreshing…» de algunas capturas es de Metro en desarrollo y no sale en producción.

## Hallazgos por flujo

Gravedad:
- **Bloqueante:** impide usar una parte de la app.
- **Alta:** un cliente lo notaría el primer día y le haría dudar de pagar.
- **Media:** confunde o resta confianza.
- **Baja:** pulido.

### Acceso y registro

**H1 · Alta · La primera pantalla es la de entrar, no la de empezar** ([01](auditoria-ux-2026-11/01-acceso-primera-pantalla.png))
- **Qué pasa:** al abrir la app por primera vez se ve «Hola de nuevo», con correo y contraseña. Crear una cuenta es un enlace pequeño al pie. El lema dice «Aprende chino», no «Prepara el HSK 2».
- **Por qué importa:** quien llega desde la tienda no sabe qué ofrece la app, y la pantalla le habla como si ya fuera usuario.
- **Recomendación:** una bienvenida de una o dos pantallas antes de pedir datos: qué es, para quién es (HSK 2 en español) y qué consigues. Con dos botones, «Empezar» (registro) y «Ya tengo cuenta». Ver P1.

**H2 · Media · El registro no valida nada y el error no dice qué falta** ([02](auditoria-ux-2026-11/02-registro-vacio-error-generico.png), [03](auditoria-ux-2026-11/03-registro-error-se-queda.png)) → **corregido en `0eb9f4f`**
- **Qué pasaba:**
  - Con los campos vacíos, el único error era «No se pudo crear la cuenta». Supabase contesta `anonymous_provider_disabled`, y la app no lo traducía.
  - El campo prometía «Al menos 8 caracteres», pero el servidor local acepta 6.
  - El error se quedaba en pantalla mientras el usuario corregía.
- **Ahora:** se valida antes de enviar («Escribe tu correo electrónico.», «Ese correo no parece válido.», «La contraseña necesita al menos 8 caracteres.») y el aviso se borra al editar.
- **Queda pendiente:** comprobar que el mínimo de contraseña del proyecto remoto también es 8. Si es 6, se puede entrar desde la web con menos.

**H3 · Baja · Formulario de acceso**
- Pulsar Intro en el teclado, con el cursor en la contraseña, cierra el teclado pero no envía.
- No hay «Continuar con Apple» ni con Google. No es obligatorio (sólo hay correo), pero es lo que más reduce el abandono en el registro.
- **Recomendación:** `onSubmitEditing` en la contraseña, y valorar Sign in with Apple.

**H4 · Baja · Cerrar sesión no pide confirmación y deja un instante en blanco**
- Un toque en «Cerrar sesión» saca de la cuenta sin preguntar. Pasa casi un segundo con la pantalla en blanco antes de «Hola de nuevo».
- **Recomendación:** pedir confirmación y mostrar la pantalla de carga de la marca en esa transición.

### Hoy (primer día)

**H5 · Alta · Hoy de un usuario nuevo es casi todo gris** ([04](auditoria-ux-2026-11/04-hoy-usuario-nuevo.png), [05](auditoria-ux-2026-11/05-hoy-usuario-nuevo-abajo.png))
- **Qué pasa:**
  - Lo primero que se ve es «0 días de racha · Récord: 0 días».
  - Del plan, sólo Ejercicios está disponible. Repasos y Reaprendizaje dicen «Nada pendiente por ahora».
  - Palabras nuevas dice «Añade un mazo en Biblioteca → Mazos para empezar», en texto y sin botón.
  - Lectura dice «Hay lecturas, pero ninguna encaja con tu nivel ahora», a alguien que se acaba de apuntar a HSK 2.
  - Práctica de examen dice «Añade una fecha de examen en tu perfil».
- **Por qué importa:** el primer minuto transmite «aquí no hay nada para ti», y el siguiente paso obliga a navegar por tres pantallas.
- **Recomendación:**
  - Crear el mazo de su nivel en el registro (P1).
  - Mientras falte, convertir cada bloque gris en una acción con botón: «Añadir mazo HSK 2», «Poner fecha del examen».
  - Esconder la racha hasta el primer día completado.

**H6 · Bloqueante · Hoy → Ejercicios dejaba la pestaña Práctica sin salida** → **corregido en `87559cc`**
- **Qué pasaba:** Hoy abría Ejercicios con `router.push('/practice/exercises')`. Si la pestaña Práctica no se había visitado antes, su pila quedaba con Ejercicios como única pantalla. No había botón de volver, el gesto no hacía nada y tocar la pestaña Práctica tampoco: Lecturas, Cuaderno de errores y Expresión quedaban inalcanzables. Lo mismo pasaba al abrir una lectura desde una ficha de gramática, y con «Volver al mazo» en Repasos.
- **Arreglo:** `openInTab` empuja con `withAnchor`, y las pilas de Biblioteca, Lecturas, Mazos y Gramática declaran `initialRouteName: 'index'`. Verificado en el simulador: desde Hoy, Ejercicios vuelve al índice de Práctica ([v1](auditoria-ux-2026-11/v1-volver-desde-ejercicios.png)).

**H7 · Media · «10 palabras nuevas · 方位名词 · 0/6»: dos contadores sin etiqueta** ([10](auditoria-ux-2026-11/10-hoy-10-palabras-0-de-6.png))
- **Qué pasa:** el título cuenta el cupo diario de palabras nuevas (10). Debajo, «0/6» es el progreso de la unidad 方位名词, que tiene 6 palabras. El nombre de la unidad sólo está en chino.
- **Recomendación:** «Unidad: 方位名词 (palabras de lugar) · 0 de 6 aprendidas». Ver P5.

**H8 · Alta · El catálogo de mazos estaba en inglés** ([09](auditoria-ux-2026-11/09-catalogo-mazos-ingles.png)) → **corregido en `2bdbaca`**
- **Qué pasaba:** era lo primero que leía un usuario nuevo al seguir la indicación de Hoy: «Foundation vocabulary, HSK level 1.», «HSK level 2 vocabulary.», «Everyday Greetings / Core greetings and polite phrases.». Los mazos añadidos copiaban ese texto.
- **Arreglo:** la migración `2026112615` traduce las plantillas y los mazos que conservan el texto original ([v2](auditoria-ux-2026-11/v2-catalogo-en-espanol.png)).
- **Queda pendiente (media):**
  - El catálogo ofrece «Añadir» en mazos que el usuario ya tiene, sin decir «Ya lo tienes».
  - Tras añadir un mazo no hay confirmación ni un «Empezar a aprender».
  - Se ofrece HSK 3 en una app de HSK 2.

### Aprender y repasar

**H9 · Alta · Palabras básicas con la glosa en inglés** ([12](auditoria-ux-2026-11/12-tarjeta-glosa-en-ingles.png)) → **corregido en `a72d19e`**
- **Qué pasaba:** con las glosas en español, la primera tarjeta del usuario nuevo (面) decía «face; side; surface; aspect; top». Faltaba la glosa española de 13 palabras de HSK 1 y 2: 本, 点, 和, 会, 两, 喂, 有一点儿, 别, 打, 等, 过去, 面 y 站.
- **Arreglo:** glosas curadas en `sense-glosses-es.json` y en los JSON de palabras, `seed.sql` regenerado, y la migración `2026112614` para las bases existentes. El contrato del corpus exige ahora el 100 % de glosas en HSK 1 y 2.
- **Queda pendiente (media):** varias tradicionales están mal para el sentido que se enseña: 面 → 麵 (que es «fideos»), 和 → 龢, 喂 → 餵, 别 → 彆, 过去 → 過 y 有一点儿 → 有. También hay que revisar el `meaning_en` de esas filas, que mezcla sentidos (别 aparece como «to leave» aunque es adverbio).

**H10 · Baja · «Variantes: 右» en casi todas las tarjetas** → **corregido en `1828c88`**
- **Qué pasaba:** la lista de variantes del corpus incluye la propia palabra. También salía «繁 X» cuando la tradicional es igual a la simplificada.
- **Arreglo:** sólo se enseñan las variantes y la tradicional distintas.

**H11 · Media · «Empezar a aprender» lleva a una pantalla de configuración, no a aprender** ([11](auditoria-ux-2026-11/11-repasos-paso-intermedio.png))
- **Qué pasa:** desde Hoy se llega a Repasos con el modo Aprender ya elegido, pero hay que pulsar otra vez «Empezar sesión». La pantalla pone delante 3 modos y 4 habilidades (Entender, Recordar, Escuchar, Leer) que un principiante no sabe elegir.
- **Recomendación:** desde Hoy, empezar la sesión directamente. Dejar el selector para quien entra por la pestaña, y plegar «Habilidad» en un «Opciones».

**H12 · Media · Aprender presenta una palabra nueva como una pregunta**
- **Qué pasa:** el modo dice «Presenta palabras nuevas con audio, pinyin y guía de trazos». Lo primero que sale es 面 sola, con «Mostrar respuesta», como si el usuario tuviera que saberla.
- **Recomendación:** en la primera exposición, enseñar la ficha completa (hanzi, pinyin, audio, significado, ejemplo) con un único «Entendido». Que la pregunta llegue en la segunda vista.

**H13 · Media · «Fácil» es el botón destacado al calificar**
- **Qué pasa:** «Fácil · 8 d» va relleno en bermellón y es el más visible, incluso en una palabra que se acaba de ver por primera vez. Empuja a calificar alto y a saltarse 8 días.
- **Recomendación:** destacar «Bien», o ninguno. Es una decisión de diseño con efecto en la retención: ver P6.

**H14 · Baja · Detalles de la tarjeta**
- La etiqueta «Acepción 1» no le dice nada al usuario: o se explica («1.º significado de 2») o se quita cuando la palabra sólo tiene uno.
- Los botones de calificación cambian de altura según lo largo que sea el significado, así que un dedo que repite el gesto acierta o no según la tarjeta.

**H15 · Media · Hoy y Repasos no cuentan lo mismo** ([19](auditoria-ux-2026-11/19-hoy-con-dias-de-uso.png))
- **Qué pasa:** con el mismo estado, Hoy decía «14 repasos» y Repasos, «13 pendientes». Hoy decía además «Repasadas 3 de 200 hoy»: el denominador era el límite diario de Tú y la barra casi no se movía.
- **Arreglado** el denominador en `884f16d`: ahora dice «Repasadas 3 de 17 hoy» ([v3](auditoria-ux-2026-11/v3-repasadas-de-hoy.png)).
- **Queda pendiente:** la diferencia 14/13. Parece una tarjeta en aprendizaje que Hoy cuenta y Repasos no; no se llegó a confirmar.

### Práctica, ejercicios y simulacro

**H16 · Alta · El simulacro no está en el índice de Práctica** ([13](auditoria-ux-2026-11/13-practica-sin-simulacro.png), [06](auditoria-ux-2026-11/06-ejercicios-unidad-sin-ejercicios.png))
- **Qué pasa:** el índice de Práctica tiene Ejercicios, Lecturas, Cuaderno de errores y Expresión. El simulacro HSK 2, que es lo que diferencia la app, es la segunda tarjeta dentro de Ejercicios. En Hoy, «Práctica de examen» está en gris hasta poner una fecha en Tú, aunque el simulacro funciona sin fecha.
- **Recomendación:** una entrada «Simulacro HSK 2» en el índice de Práctica. En Hoy, sin fecha de examen, ofrecer el simulacro igualmente («Haz un simulacro para saber dónde estás») con un enlace para poner la fecha. Ver P4.

**H17 · Alta · Durante el simulacro, un toque en una pestaña lo abandona** ([17](auditoria-ux-2026-11/17-simulacro-intro-sin-salida.png), [18](auditoria-ux-2026-11/18-simulacro-con-pestanas.png))
- **Qué pasa:**
  - La pantalla de inicio no tiene botón de volver; el gesto está desactivado a propósito.
  - Durante el examen siguen visibles las cinco pestañas. Tocar «Hoy» a mitad del 听力 sale del examen sin aviso mientras el reloj sigue corriendo.
  - Hoy no muestra «Tienes un simulacro en curso»: el progreso está guardado, pero sólo se recupera volviendo a Práctica → Ejercicios → Simulacro completo.
- **Recomendación:** presentar el simulacro a pantalla completa, fuera de las pestañas (modal `fullScreenModal`). Con un «Salir del simulacro» explícito que confirme, y un aviso en Hoy cuando haya uno a medias. Ver P4.

**H18 · Alta · Ejercicios de parejas: un error se veía como un acierto** ([07](auditoria-ux-2026-11/07-parejas-todas-en-verde.png), [08](auditoria-ux-2026-11/08-parejas-fallo-con-checks-verdes.png)) → **corregido en `b9e837b`**
- **Qué pasaba:** cada pareja hecha salía con un ✓ verde, fuera correcta o no. Tras «Comprobar», la pantalla decía «No del todo · 2 parejas sin emparejar bien: 书、家» con las ocho casillas en verde, y no enseñaba cuál era la pareja correcta.
- **Arreglo:** mientras se responde, una pareja lleva el mismo número a los dos lados. Al comprobar, cada palabra se marca con ✓ o ✗ y las falladas enseñan su significado («→ libro»).

**H19 · Media · La primera unidad no tiene ejercicios propios** ([06](auditoria-ux-2026-11/06-ejercicios-unidad-sin-ejercicios.png))
- **Qué pasa:** el usuario nuevo de HSK 2 empieza en la unidad «方位名词», sin traducción. La pantalla dice «Todavía no tiene ejercicios propios: repaso general de HSK 1», y los ejercicios son de 茶/水/书/家 y 老师, no de palabras de lugar.
- **Por qué importa:** la primera sesión dice, literalmente, que el contenido no está terminado.
- **Recomendación:** ordenar las unidades para que la primera tenga ejercicios propios, o generar los que faltan antes de vender. No mostrar el aviso como texto principal.

**H20 · Media · Las sesiones de ejercicios no tienen salida ni se guardan**
- **Qué pasa:** en Ejercicios no hay botón de salir; sólo se sale por las pestañas. Si se cierra la app a mitad, la sesión se pierde sin aviso y vuelve a «Empezar». Tampoco se ve la traducción de la frase en «Ordena la frase».
- **Recomendación:**
  - Una X con «¿Salir? Perderás el progreso de esta sesión», o guardar la sesión como ya se hace con el simulacro.
  - Enseñar la traducción en los ejercicios de ordenar.
  - En opción múltiple, marcar la respuesta correcta en verde tras comprobar. Ahora queda con el borde bermellón de «seleccionada», que se lee como error.

### Lecturas

**H21 · Alta · La lectura queda fuera del plan diario casi siempre** ([14](auditoria-ux-2026-11/14-lecturas-todas-dificiles.png), [19](auditoria-ux-2026-11/19-hoy-con-dias-de-uso.png))
- **Qué pasa:** el paso Lectura de Hoy decía «Hay lecturas, pero ninguna encaja con tu nivel ahora» al usuario nuevo y también al usuario con 102 palabras en repaso. En la lista, las 48 lecturas de HSK 2 salen como «0 % conocido · Difícil · Sin empezar».
- **Por qué importa:** una de las funciones más trabajadas (audio frase a frase, significado contextual) no entra nunca en la rutina diaria.
- **Recomendación:**
  - Revisar el umbral de comprensibilidad del planificador (`best()` en `packages/domain/src/planner/plan.ts`).
  - Tener lecturas de HSK 1 para el arranque.
  - Cuando no haya una lectura ideal, proponer la más cercana con «Lectura con ayuda: pinyin activado».

**H22 · Media · «Empezar lectura» abre la lista, no la lectura recomendada**
- **Qué pasa:** el paso Lectura del plan trae el id de la lectura elegida (`payload.id`), pero `TodayScreen` navega a `/practice/readings`. El usuario tiene que adivinar cuál le proponían.
- **Recomendación:** abrir esa lectura (`openInTab('/practice/readings/<id>')`), tras confirmar si el id es el slug o el uuid. No se corrigió porque en ninguno de los dos recorridos el paso estuvo disponible para comprobarlo.

**H23 · Media · El lector pone ocho controles antes del texto** ([15](auditoria-ux-2026-11/15-lector-cabecera.png))
- **Qué pasa:**
  - Antes de la primera frase están la gramática de la lectura (sólo en chino: «时间副词 2.7.3 · 副词»), el nivel, el formato, Reproducir, tres velocidades, «Voz neuronal», «Marcar marcador», «Marcar como leída» y «Mostrar pinyin».
  - El texto empieza en la mitad inferior de la pantalla.
  - En algunas frases, el «。» final cae solo en una línea.
- **Recomendación:**
  - Título y texto arriba; la reproducción, en una barra fija abajo; el resto, en un menú «⋯».
  - «Marcar como leída» al final del texto, no antes.
  - Gramática con nombre en español.
  - Que la puntuación no se separe de la palabra anterior.

### Expresión

**H24 · Media · A un principiante se le pide redactar en chino** ([16](auditoria-ux-2026-11/16-expresion-tarea-para-novato.png))
- **Qué pasa:**
  - Con una palabra aprendida, Expresión ofrece «Un compañero nuevo te pregunta cuánto tiempo llevas trabajando en la empresa… Contéstale. Entre 10 y 50 caracteres», con «Usa la estructura: 年 / 小时 / 岁 / 块».
  - Sin la clave de IA, la respuesta además no cuenta.
  - El aviso «Sin permiso de micrófono… Puedes activarlo en Ajustes» ocupa la cabecera aunque el usuario no haya pedido pronunciar.
- **Recomendación:**
  - Desbloquear las tareas comunicativas por nivel real, igual que se hace con la escritura de caracteres.
  - No mostrarlas mientras la corrección no esté activada en producción.
  - Llamar «palabras útiles» a lo que hoy se llama «estructura».

### Tú, ajustes y cuenta

**H25 · Bloqueante para publicar · No se puede borrar la cuenta; no hay privacidad, términos ni pago**
- **Qué pasa:** Tú tiene objetivos, algoritmo, apariencia y «Cerrar sesión». No hay «Eliminar cuenta», ni enlaces a la política de privacidad o a los términos, ni gestión de suscripción.
- **Por qué importa:** App Store rechaza las apps con registro que no permiten borrar la cuenta desde la propia app (guía 5.1.1(v)). La ficha de la tienda exige una URL de privacidad, y sin un modelo de pago no hay producto que vender.
- **Recomendación:** ver P2.

**H26 · Media · La fecha del examen se escribe a mano como «AAAA-MM-DD»** ([23](auditoria-ux-2026-11/23-tu-fecha-examen-texto.png))
- **Qué pasa:** la fecha que activa la práctica de examen en Hoy se escribe en un campo de texto con formato ISO y un botón «Guardar» aparte. No hay selector de fecha, ni cuenta atrás, ni se comprueba que la fecha sea futura.
- **Recomendación:** un selector de fecha nativo, preguntado en el onboarding y guardado sin botón aparte. Con ella, una cuenta atrás en Hoy («Faltan 52 días»).

**H27 · Media · Tú ofrece niveles 1–6 en una app de HSK 2, y no lleva a Progreso**
- **Qué pasa:**
  - «Nivel actual» deja elegir del 1 al 6, cuando el contenido cubre HSK 1–3 y el producto es de HSK 2.
  - El perfil dice «Estudiante autodidacta», con las iniciales del correo («PR»), y no hay nombre.
  - Progreso sólo se abre desde un botón en Hoy («Ver analítica») y no tiene botón de volver: es una pestaña oculta.
- **Recomendación:**
  - Limitar el nivel a lo que hay contenido, o explicarlo.
  - Pedir un nombre.
  - Enlazar Progreso desde Tú y darle una cabecera con «Volver».

### Progreso

**H28 · Media · Progreso hablaba con términos internos** ([20](auditoria-ux-2026-11/20-progreso-jerga-migracion.png), [21](auditoria-ux-2026-11/21-progreso-decimal-ingles.png)) → **corregido en `e368677` y `09a9f32`**
- **Qué pasaba:**
  - «Medido exclusivamente sobre repasos con registro de fase (los repasos anteriores a la migración quedan excluidos…)»
  - «Demostrado por competencia individual»
  - «Estabilidad ≥ 30 d y retención activa»
  - «errores en cola de consolidación»
  - «4.5 consultas / 100 car.», con el punto decimal inglés
- **Ahora:** «Qué parte de tus repasos aciertas, sin contar las palabras que aún estás aprendiendo», «Recordadas 30 días o más», «errores que todavía repites» y «4,5».
- **Queda pendiente (baja):** «Último simulacro: 3 % · Evolución: 92 % → 3 %» compara un simulacro completo con otro entregado casi en blanco. Conviene marcar los entregados antes de tiempo o excluirlos de la evolución.

### Caminos de error

**H29 · Bien · Sin red, Hoy degrada con dignidad** ([22](auditoria-ux-2026-11/22-hoy-sin-red.png))
- Con el gateway parado, Hoy mantiene los datos ya cargados y muestra «Sin conexión. Revisa la red e inténtalo de nuevo» con «Reintentar».
- Mejora posible: decir que se puede seguir repasando sin conexión, que es verdad y es un argumento de venta.

**No se pudo comprobar:** el doble toque en las calificaciones. Los toques del simulador cayeron fuera de los botones, que cambian de altura según la tarjeta (H14).

## Lo corregido

Cada arreglo tiene un test que fallaba antes y su propio commit. Ninguno se ha subido.

| Commit | Hallazgo | Qué se corrigió | Test |
|---|---|---|---|
| `87559cc` | H6 | Las pantallas de otra pestaña se abren con su índice debajo (`openInTab` con `withAnchor`; `initialRouteName` en Biblioteca, Lecturas, Mazos y Gramática) | `src/navigation/openInTab.test.tsx` (Hoy → Ejercicios, lectura y mazo; volver lleva al índice) y expectativas de `TodayScreen`/`GrammarScreen` |
| `b9e837b` | H18 | Las parejas se numeran sin darse por buenas; al comprobar, ✓/✗ y la pareja correcta | `MatchingExercise.test.tsx` |
| `a72d19e` | H9 | Glosa española para 13 palabras de HSK 1 y 2; migración `2026112614` | `scripts/corpus-contract.test.js` exige 300/203 glosas |
| `2bdbaca` | H8 | Catálogo de mazos y mazos copiados, en español; migración `2026112615` | `scripts/migrations-contract.test.js` |
| `0eb9f4f` | H2 | El registro valida correo, formato y 8 caracteres, y borra el aviso al editar | `src/screens/auth/sign-up.test.tsx` |
| `884f16d` | H15 | «Repasadas X de Y» usa lo de hoy, no el límite diario | `TodayScreen.test.tsx` |
| `09a9f32` | H28 | Coma decimal en «consultas / 100 car.» | `ProgressScreen.test.tsx` |
| `e368677` | H28 | Progreso sin términos internos | `ProgressScreen.test.tsx` |
| `1828c88` | H10 | La tarjeta no repite la palabra como variante ni como tradicional | `FlashCardView.test.tsx` |

**Verificado en el simulador:**
- Volver desde Ejercicios abierto desde Hoy ([v1](auditoria-ux-2026-11/v1-volver-desde-ejercicios.png)).
- Catálogo en español ([v2](auditoria-ux-2026-11/v2-catalogo-en-espanol.png)).
- «Repasadas 3 de 17 hoy» ([v3](auditoria-ux-2026-11/v3-repasadas-de-hoy.png)).

El resto se verificó con sus tests. Las dos migraciones nuevas se aplicaron a mano en la base local y llegarán a producción con el siguiente push a `master`.

**Datos de prueba que quedan en la base local:**
- Una cuenta nueva (`auditoria.…@hanyu.test`, credenciales en `supabase/seed-test-user.md`).
- El usuario de prueba con unas semanas de uso sembradas: `user_stats` de 17 días y 90 estados de reconocimiento pasados a repaso.

## Estado de las propuestas (26-11-2026)

Se implementaron las siete propuestas en `master`, sin push, con TDD y un commit por paso lógico. Antes de cada una que no era trivial se escribió un plan corto en `docs/superpowers/plans/2026-11-26-ux-pN-*.md`. Cada propuesta se comprobó en el simulador; las capturas empiezan por `p1-`…`p7-`.

| Propuesta | Qué quedó hecho | Commits | Capturas |
| --- | --- | --- | --- |
| **P1** · Onboarding | Bienvenida para instalaciones nuevas; tres pasos al registrarse (cómo funciona, nivel y fecha del examen en un calendario, diagnóstico opcional); plan de HSK 1 + 2 creado al terminar; marca `onboarding_completed_at` en la base; el primer día Hoy dice «Tu primer día» en vez de «0 días de racha». | `fcf16b2` `401e067` `cc390ed` `a32e903` `83e4c76` `cf9a9a6` | [bienvenida](auditoria-ux-2026-11/p1-bienvenida.png), [paso 1](auditoria-ux-2026-11/p1-paso1.png), [paso 2](auditoria-ux-2026-11/p1-paso2-nivel-y-fecha.png), [paso 3](auditoria-ux-2026-11/p1-paso3-diagnostico.png), [Hoy](auditoria-ux-2026-11/p1-hoy-tras-onboarding.png) |
| **P2** · Cuenta y legal | Edge Function `delete-account` (service role sólo en el servidor, exige `{ confirm: true }`); «Eliminar cuenta» en Tú con doble confirmación; política de privacidad y términos en `docs/legal/`, en Tú y en el registro. `supabase-deploy.yml` despliega ahora todas las funciones, con un test que lo vigila. | `1e42817` `81cc6ac` `86bc840` `2f3c89d` | [Tú](auditoria-ux-2026-11/p2-tu-legal-y-cuenta.png), [privacidad](auditoria-ux-2026-11/p2-privacidad.png), [confirmación 1](auditoria-ux-2026-11/p2-eliminar-confirmacion-1.png), [confirmación 2](auditoria-ux-2026-11/p2-eliminar-confirmacion-2.png) |
| **P3** · Pestañas | «Simulacro HSK 2» como primera tarjeta de Práctica; Progreso dentro de Tú con cabecera y «‹ Tú»; la ruta vieja `/progress` redirige; un test comprueba que ningún enlace interno apunta a una ruta que no existe. | `0f36381` `25f2b23` | [Práctica](auditoria-ux-2026-11/p3-practica-indice.png), [Progreso](auditoria-ux-2026-11/p3-progreso-en-tu.png) |
| **P4** · Simulacro aparte | A pantalla completa (ruta raíz `/exam`, sin pestañas); «Salir del simulacro» con «Seguir», «Guardar y salir» y «Salir sin guardar»; aviso en Hoy con «Reanudar simulacro»; en Hoy se ofrece siempre, sin exigir fecha (antes «Empezar examen» abría Repasos); la pantalla previa pide auriculares y un sitio tranquilo. | `56e28a7` `50e4c45` `bace3cd` `675c6c2` | [sin pestañas](auditoria-ux-2026-11/p4-simulacro-sin-pestanas.png), [salir](auditoria-ux-2026-11/p4-salir-del-simulacro.png), [aviso](auditoria-ux-2026-11/p4-hoy-simulacro-a-medias.png), [Hoy](auditoria-ux-2026-11/p4-hoy-simulacro-sin-fecha.png), [pantalla previa](auditoria-ux-2026-11/p4-simulacro-pantalla-previa.png) |
| **P5** · Títulos en español | `title_es` para los 165 puntos de gramática (107 títulos distintos), las unidades y las 48 lecturas, como contenido validado: el contrato del corpus y el generador del seed fallan si falta uno. Migración para las bases ya creadas. El español va debajo del chino en Gramática, el lector, Lecturas, Hoy y Ejercicios. | `de52ec3` `ac56d99` `d040fe9` `c21b5fc` | [gramática](auditoria-ux-2026-11/p5-gramatica-lista.png), [ficha](auditoria-ux-2026-11/p5-gramatica-ficha.png), [lecturas](auditoria-ux-2026-11/p5-lecturas-lista.png), [lector](auditoria-ux-2026-11/p5-lector.png), [Hoy](auditoria-ux-2026-11/p5-hoy-unidad-en-espanol.png) |
| **P6** · Botón destacado | El destacado al valorar es «Bien»; «Fácil» pasa a secundario. | `c31dcfb` | [repaso](auditoria-ux-2026-11/p6-bien-destacado.png) |
| **P7** · Lecturas en el plan | Regla en `packages/domain`: la lectura ideal si la hay; si no, la más asequible de las que quedan por leer (palabras conocidas, en estudio u objetivo; a igualdad, la primera del catálogo), con el pinyin activado. Sin lectura sólo si ya las has leído todas. «Empezar lectura» abre la lectura propuesta (H22). | `0b0ffed` `19fbff0` | [Hoy](auditoria-ux-2026-11/p7-hoy-lectura-con-ayuda.png), [lectura](auditoria-ux-2026-11/p7-lectura-propuesta-con-pinyin.png) |

**Pendiente:**
- **Modelo de pago** (P2): sin implementar, como se pidió. Falta la decisión de negocio (suscripción con prueba, pago único o freemium); después vendrían el muro de pago, «Restaurar compras» y la gestión de la suscripción. Los términos dejan el precio como `[PENDIENTE: modelo de pago…]`.
- **Textos legales** (P2): son un borrador. Hay que rellenar `[RESPONSABLE]`, `[CORREO DE CONTACTO]`, `[DOMICILIO]` y `[FECHA]` y revisarlos con un profesional antes de publicar.
- **Lecturas de HSK 1 y HSK 3** (P7): **hechas después** (`40d6323`, `46dde46`, `d94770f`). Son 12 de HSK 1 y 12 de HSK 3, en cuatro series nuevas, con audio provisional de edge-tts. La lista ofrece los tres niveles, y Hoy busca lecturas en el nivel actual y en el anterior, así que a un alumno de HSK 2 que empieza le propone primero las de HSK 1 ([lectura](auditoria-ux-2026-11/l1-lectura-hsk1-desde-hoy.png), [HSK 3](auditoria-ux-2026-11/l3-lista-hsk3.png)).
- **Umbral de comprensibilidad** (P7): no se ha tocado (92–98 %). La lectura con ayuda cubre el hueco mientras se decide con datos de la beta.
- **«Conocida» exige 30 días de estabilidad** (H21): por eso las lecturas salen al «0 % conocido» durante las primeras semanas. Ahora la lectura con ayuda cuenta también las palabras en estudio, pero la etiqueta de la lista sigue con la definición estricta.
- **Despliegue:** nada se ha subido; el push a `master` lanzaría `supabase-deploy.yml`, que aplica las migraciones `2026112616` y `2026112617` y despliega `delete-account`, `grade-communicative` y `pronunciation-assess`.

**Decisiones de producto tomadas por la vía conservadora:**
- **Mazos del plan:** el onboarding crea siempre HSK 1 + 2, sea cual sea el nivel declarado; el nivel sólo decide si se sugiere el diagnóstico, y el diagnóstico quita lo que ya se sabe.
- **Fecha del examen:** se elige en un calendario propio en JS, sin dependencia nativa nueva, y se puede dejar para luego.
- **Simulacro:** pasa a una ruta raíz `/exam`. La ruta vieja `/practice/exam/...` redirige, para no romper enlaces.
- **Borrado de cuenta:** borra el usuario de auth y todo lo personal cae en cascada; el contenido generado compartido se queda sin autor.
- **Simulacro en Hoy:** se ofrece siempre, pero nunca se destaca como lo siguiente por hacer, porque dura casi una hora.
- **Lectura con ayuda:** se abre con el pinyin visible (`?pinyin=1`) y se puede ocultar.

## Propuestas de producto

**P1 · Onboarding de tres pasos y diagnóstico en el registro** (H1, H5, H7, H26)
- **Por qué:** hoy el usuario nuevo no recibe ninguna pregunta y termina en un Hoy casi vacío.
- **Propuesta:**
  1. Bienvenida: qué es la app y para quién.
  2. Nivel y objetivo: «¿Ya sabes HSK 1?», «¿Cuándo es tu examen?», con selector de fecha y la opción «Aún no lo sé».
  3. Diagnóstico corto, el que ya existe en `/diagnostic`, opcional.
  4. Con eso, crear los mazos que tocan (HSK 1 si no lo domina, HSK 2) y aterrizar en Hoy con «Empezar a aprender» como primera acción.
- **Recomendación:** hacerlo antes de cualquier campaña. Es lo que más convierte instalación en uso.
- **Estado:** implementado (ver «Estado de las propuestas»).

**P2 · Cumplimiento y modelo de pago** (H25)
- **Por qué:** sin estas piezas no se puede publicar ni cobrar.
- **Propuesta:**
  - «Eliminar cuenta» en Tú, con confirmación y una Edge Function que borre los datos del usuario.
  - Enlaces a la política de privacidad y a los términos, en el registro y en Tú.
  - Decidir el modelo: suscripción con prueba gratuita, pago único o freemium. Con eso, paywall, «Restaurar compras» y gestión de la suscripción, por ejemplo con RevenueCat.
- **Recomendación:** el borrado de cuenta y la privacidad son obligatorios; el modelo de pago es la decisión de negocio que falta.
- **Estado:** borrado de cuenta y textos legales implementados; el modelo de pago, pendiente de decisión.

**P3 · Navegación: qué va en cada pestaña** (H11, H16, H27)
- **Por qué:**
  - «Repasos» es a la vez el sitio de aprender palabras nuevas y el de repasar.
  - «Práctica» mezcla ejercicios, lecturas, errores y expresión, y esconde el simulacro.
  - Progreso no tiene pestaña ni botón de volver.
- **Propuesta:**
  - Hoy como único punto de partida diario, que abre las sesiones directamente.
  - Práctica con el simulacro arriba.
  - Progreso dentro de Tú, con cabecera y «Volver».
- **Recomendación:** empezar por lo barato: el simulacro en el índice de Práctica y Progreso enlazado desde Tú.
- **Estado:** implementado lo barato (simulacro en Práctica, Progreso en Tú). La reorganización de Repasos y Práctica no se ha tocado.

**P4 · El simulacro como experiencia aparte** (H16, H17)
- **Por qué:** es la función que justifica pagar, y ahora se esconde y se abandona sin querer.
- **Propuesta:**
  - Modal a pantalla completa, sin pestañas.
  - Pantalla previa con duración, auriculares y «busca un sitio tranquilo».
  - «Salir del simulacro» con confirmación.
  - Aviso en Hoy cuando haya uno a medias.
  - En Hoy, ofrecerlo sin exigir una fecha de examen.
- **Recomendación:** implementarlo antes de lanzar.
- **Estado:** implementado.

**P5 · Todo el contenido visible, en español** (H7, H19, H23)
- **Por qué:**
  - Los títulos de unidades y de gramática están sólo en chino (方位名词, 时间副词, 固定格式), y un alumno de HSK 2 no los entiende.
  - Las lecturas no tienen título en español.
- **Propuesta:** un `title_es` en unidades, gramática y lecturas: «方位名词 · Palabras de lugar».
- **Recomendación:** hacerlo junto con la revisión de las tradicionales y del `meaning_en` (H9).
- **Estado:** implementado para unidades, gramática y lecturas. La revisión de H9 sigue pendiente.

**P6 · Botón destacado al calificar** (H13)
- **Por qué:** «Fácil» destacado empuja a calificar alto y reduce la retención real que luego mide Progreso.
- **Propuesta:** destacar «Bien», o ninguno, y medir el reparto de calificaciones antes y después.
- **Recomendación:** destacar «Bien».
- **Estado:** implementado. Falta medir el reparto de calificaciones antes y después.

**P7 · Lecturas en el plan diario** (H21, H22)
- **Por qué:** con el umbral actual, el plan casi nunca propone lectura.
- **Propuesta:**
  - Bajar el umbral o proponer la lectura más cercana con ayuda (pinyin activado).
  - Añadir lecturas de HSK 1 para el arranque.
  - Que «Empezar lectura» abra la lectura propuesta.
- **Recomendación:** decidir el umbral con datos de la prueba beta. Que el botón abra la lectura propuesta es un arreglo pequeño que puede ir ya.
- **Estado:** implementadas la lectura con ayuda, el botón y las lecturas de HSK 1 (y de HSK 3). El umbral sigue pendiente.
