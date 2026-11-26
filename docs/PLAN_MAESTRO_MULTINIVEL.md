# Plan maestro: de «preparar el HSK 2» a «chino en español, por niveles»

Fecha: 26 de noviembre de 2026.

Antecedentes: `docs/PLAN_MAESTRO_HSK2_3_0.md` (planes 0–14), `docs/PRUEBA_INTEGRAL_2026-11.md` y `docs/AUDITORIA_UX_2026-11.md`.

## Decisión

La app deja de ser «la app para aprobar el HSK 2» y pasa a ser **la app para aprender chino en español, de cero, por niveles HSK 1 → 2 → 3**.

El examen deja de ser la identidad del producto y pasa a ser una función más:
- hay **un simulacro por nivel**;
- quien tenga fecha de examen recibe un plan orientado a esa fecha;
- quien no la tenga estudia el camino sin ver nada del examen que no haya pedido.

Alcance de esta versión: **niveles HSK 1, 2 y 3 del formato 3.0**. Para esos tres niveles ya existen diccionario, gramática (49 + 59 + 57 puntos) y unidades (45 + 56 + 57).

Para HSK 4 y siguientes no hay datos. Este plan no los cubre, pero cada pieza se diseña para que **añadir un nivel sea solo contenido**: ficheros de corpus validados en la build, sin tocar código.

Sigue fuera de alcance el modelo de pago, que decide el usuario.

## Dónde estamos (inventario a 26-nov)

| Pieza | HSK 1 | HSK 2 | HSK 3 | Atado a HSK 2 en código |
|---|---|---|---|---|
| Palabras del diccionario | 300 | 203 | 506 | — |
| Puntos de gramática con contenido | 49 | 59 | 57 | — |
| Unidades | 45 | 56 | 57 | — |
| Lecturas | 12 (en curso) | 48 | 12 (en curso) | — |
| Tareas comunicativas | 0 | 24 | 0 | `getCommunicativeTasks(maxLevel)` |
| Ejercicios del banco | 10 | 10 | 10 | — |
| Simulacro (formas) | 0 | 3 (A, B, C) | 0 | `exam/validate.ts: MAX_LEVEL = 2`, `exam-structure.json`, `ExamRunner`, `parts.tsx` |
| Marca y textos | — | — | — | «HSK 2 EN ESPAÑOL», «Así vas a preparar el HSK 2», «Simulacro HSK 2», «Prepara tu plan de estudio de HSK 2», etiqueta HSK2 en Hoy |
| Plan y progreso | — | — | — | El onboarding crea siempre HSK 1 + 2; el progreso responde a «¿estoy listo para HSK 2?» |

**Sílabo verificado por el Plan 17 (26-nov):** las cifras 300/203/506 son las del **sílabo oficial 2025** (新版HSK考试大纲), no las del corpus comunitario ni las de la norma de 2021 (500/772/973).
- El Plan 1B lo importó de la transcripción `krmanik/HSK-3.0` «New HSK (2025)», fijada por SHA-256 en `data/sources.json`.
- Palabras: 300/500/1000 acumuladas, que la transcripción da en 300/204/507 filas porque numera las acepciones.
- Caracteres: 246/125/284; de escritura, 100 hasta HSK 2 y 150 en HSK 3.
- No hay que reimportar nada.
- Queda por confirmar en el PDF oficial si las dos filas repetidas (`过` en HSK 2, `得` en HSK 3) son dos acepciones. Detalle en `docs/superpowers/plans/2026-11-26-plan-17-contenido-por-nivel.md`.

## Planes

### Plan 15 — Objetivo del usuario y marca

Sustituir «tu examen de HSK 2» por un objetivo explícito del usuario.

- **Modelo**, en `user_settings` y por migración:
  - `current_level` (1–3, ubicado por el diagnóstico o elegido);
  - `goal`: `'learn'` o `'exam'`;
  - `exam_level` (1–3, sólo con `goal = 'exam'`);
  - `exam_date`, opcional.

  `exam_date` ya existe y se conserva.
- **Onboarding (P1 rehecho):**
  - bienvenida;
  - «¿Desde dónde empiezas?», con tres opciones: de cero, ya sé algo (diagnóstico) o elijo mi nivel;
  - «¿Para qué?», con dos opciones: aprender, o preparar el examen de HSK N con fecha opcional;
  - plan creado.

  Ya no crea siempre los mazos de HSK 1 y 2: crea los del nivel actual (ver Plan 16).
- **Marca:**
  - fuera todo «HSK 2» fijo de la interfaz (inventario con grep, como en la unificación al español);
  - la etiqueta de Hoy muestra el nivel actual;
  - el lema de acceso pasa a ser «Chino en español» o similar;
  - los textos legales no cambian.
- **Hoy:** el paso del simulacro sólo aparece con `goal = 'exam'`, o cuando el nivel actual está casi completo, como prueba de nivel.

Hecho cuando no queda ningún «HSK 2» literal en la interfaz que no dependa de datos, y el onboarding sabe llevar a alguien de cero sin examen y a alguien con examen de HSK 3 en fecha.

### Plan 16 — Camino por niveles

Hacer que el nivel avance solo.

- **Progresión:**
  - las unidades forman un camino continuo 1.x → 2.x → 3.x;
  - el nivel actual sube cuando se cumple un umbral explícito, por ejemplo un porcentaje del vocabulario del nivel con reconocimiento asentado y la gramática del nivel vista;
  - el umbral es una constante de `packages/domain` con su test, no un número escondido en una pantalla.
- **Mazos:**
  - el mazo del nivel siguiente se añade solo al subir de nivel, o antes si el usuario lo pide;
  - nada de crear todos los mazos de golpe.
- **Diagnóstico:**
  - abarca HSK 1–3 y ubica el nivel;
  - hoy está pensado para el HSK 2: revisa sus preguntas por nivel.
- **Planificador:**
  - las palabras nuevas, la lectura, la gramática y la expresión salen del nivel actual;
  - los repasos salen de todo lo aprendido;
  - si el objetivo es un examen de nivel superior al actual con fecha, el plan acelera y lo dice.
- **Progreso** por nivel: lo dominado del nivel actual, lo que falta para el siguiente y, si hay examen, la preparación para ese nivel.

### Plan 17 — Contenido parametrizado por nivel

Requisito de los planes 18, 19 y 20. Quita los topes de nivel del código y deja el validador listo para cualquier nivel.

- **Syllabus:**
  - comparar `hsk{1,2,3}-words.json` y los caracteres con el syllabus oficial HSK 3.0 por banda;
  - si no coinciden, se importa el oficial, se regenera lo que dependa de él y se validan de nuevo lecturas, gramática y simulacro;
  - el resultado queda documentado en el plan con las cifras.
- **Validadores:**
  - `exam/validate.ts` usa el nivel de la forma (`hsk_level` en `exam-forms.json`), no `MAX_LEVEL = 2`;
  - las lecturas validan contra el nivel de su serie, como ya hace `vocabulary.ts` con `maxLevel`;
  - las tareas comunicativas validan contra su `hsk_level`;
  - cada pieza de corpus declara su nivel, y la build falla si no lo declara.
- **Cobertura mínima por nivel como test del catálogo.** Las cifras de partida, ajustables en el propio plan, son:
  - lecturas: HSK 1 ≥ 30, HSK 2 ≥ 48, HSK 3 ≥ 40;
  - tareas comunicativas: ≥ 16 por nivel;
  - ejercicios: al menos uno por unidad con palabras;
  - simulacro: 3 formas por nivel.

  El test falla hasta que el contenido de los planes 18–20 llega, así que se introduce en modo informe y se vuelve estricto al cerrar el Plan 20. Es el mismo patrón de cobertura que ya usa el catálogo de lecturas.

### Plan 18 — Simulacro por nivel

- **Formato oficial:** conseguir y transcribir los exámenes de muestra (样卷) oficiales del HSK 3.0 de los niveles 1 y 3, igual que se hizo con el `HSK（二级）样卷` del Plan 12.
  - Fuente: la web oficial de Chinese Testing International. La sesión los busca en la web.
  - **Si no los encuentra, se para y lo pide al usuario.** No se inventa un formato.
- **Generalizar:**
  - `exam-structure.json` pasa a tener una estructura por nivel;
  - el tipo `ExamGroup`, `parts.tsx` y `ExamRunner` cubren los tipos de parte de los tres niveles;
  - lo que sea igual que en HSK 2 se reutiliza.
- **Contenido:** 3 formas por nivel para HSK 1 y HSK 3, con audio provisional en edge-tts e imágenes en SVG o con codex, como en HSK 2. Todas validadas contra su nivel.
- **App:**
  - «Simulacro HSK N» elige el nivel (por defecto `exam_level` o el actual);
  - el progreso guarda los resultados por nivel;
  - la reanudación y la pantalla completa (P4) siguen funcionando.

### Plan 19 — Tareas comunicativas y ejercicios de HSK 1 y 3

- **Tareas comunicativas:** ≥ 16 para HSK 1 y ≥ 16 para HSK 3, con el mismo formato y las mismas reglas que las 24 de HSK 2. La cola de expresión las sirve según el nivel actual.
- **Ejercicios:** banco por unidad para HSK 1 y HSK 3. Hoy dice «repaso general» cuando una unidad no tiene ejercicios propios; el objetivo es que eso sea la excepción.

### Plan 20 — Lecturas de HSK 1 y 3

- Continúa el trabajo que ya está en curso: 12 lecturas de HSK 1 y 12 de HSK 3, en series por nivel, sin commitear al escribir esto.
- Lleva el corpus hasta la cobertura del Plan 17: series con personajes, una pregunta inferencial por lectura, acepciones anotadas y audio por frase.
- Al terminar, el test de cobertura del Plan 17 se vuelve estricto.

## Secuencia y paralelismo

```
15 ──► 16
17 ──► 18
   ├─► 19      (18, 19 y 20 en paralelo: tocan ficheros distintos)
   └─► 20      (lo ya empezado de 20 puede seguir mientras se hace 17)
```

- Los planes 15 y 17 son independientes y pueden ir a la vez. El 15 toca sobre todo la app y los ajustes; el 17, `packages/domain` y los catálogos.
- El 16 necesita el modelo de objetivo del 15.
- Los planes 18, 19 y 20 necesitan los validadores por nivel del 17. Entre ellos no se pisan:
  - el 18 trabaja en `exam*` y en `apps/mobile/src/exam`;
  - el 19 en `communicative/` y `exercises/`;
  - el 20 en `readings/`.
- Si van a la vez, cada sesión commitea sólo sus ficheros.

## Reglas de ejecución

Son las mismas que en los planes anteriores:
- cada plan escribe su plan detallado (superpowers:writing-plans) en `docs/superpowers/plans/` y se ejecuta en directo, sin subagentes;
- en `master` y en el checkout principal, sin worktree ni rama;
- sin push hasta que el usuario lo pida;
- commits con `git commit -m "..." -- <rutas>`;
- TDD y un commit por paso;
- toda la interfaz en español de España, tuteando;
- ningún secreto en el repo, que es público;
- contenido como ficheros del repo validados en la build: un validador con excepciones no es un validador;
- cada plan se verifica en el simulador iOS contra el Supabase local, con capturas.

## Lo que sigue siendo del usuario

- El modelo de pago.
- La revisión legal de `docs/legal/`.
- La suscripción de Azure para el audio con licencia definitiva.
- Una revisión nativa del contenido.
- Los exámenes de muestra oficiales de HSK 1 y 3 del formato 3.0, si la sesión no los encuentra.
