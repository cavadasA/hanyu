# HSK 3 con formato 3.0: estructura de la muestra oficial

Transcripción de la estructura del examen para el simulacro (Plan 18). Como con el HSK 1 y
el HSK 2, de la muestra **solo se toma la estructura**: aquí no hay ninguna pregunta,
imagen, audio ni la clave. El fichero que lee el código es
`server/db/seeds/exam/hsk3/structure.json`, y `scripts/exam-structure-contract.test.js`
comprueba que cuadra con lo de aquí.

## Fuentes

- **Página y zip oficial:** los mismos que en `hsk1-3.0-estructura.md`, consultados el 27-nov-2026.
  Del zip se leyeron por rangos solo tres ficheros:
  - `HSK/HSK（三级）样卷.pdf` (433 896 bytes), del 中外语言交流合作中心.
  - `HSK/HSK（三级）样卷答案.pdf`: clave; se usó solo para saber qué opción gasta el ejemplo de
    cada grupo. Para 书写 2 da «参考答案», respuestas de referencia y no únicas.
  - `HSK/音频/HSK（三级）样卷.mp3`: 24:07,7 (1 447,7 s).

## Portada de la muestra

«HSK（三级）分三部分，共 70 题»:
- 听力: 30 preguntas, unos 23 minutos.
- 阅读: 30 preguntas, 30 minutos.
- 书写: 10 preguntas, 20 minutos.

Después de 听力 hay **5 minutos** para la hoja de respuestas. El examen dura unos 83
minutos, incluidos 5 minutos para los datos del candidato.

## Partes

**Sin pinyin impreso**, salvo encima del hueco de 书写 1.

| Parte | Preguntas | Estímulo | Respuesta | Grupo | Tipo (`kind`) |
|---|---|---|---|---|---|
| L1 听力 1 | 1–10 (10) | diálogo corto en audio | imagen del grupo | grupo 1 (1–5): 6 imágenes A–F, el ejemplo gasta una; grupo 2 (6–10): 5 imágenes A–E, sin ejemplo y con su propio aviso de inicio | `image_match` |
| L2 听力 2 | 11–20 (10) | diálogo de 2 turnos y pregunta, en audio | 1 de 3 respuestas impresas | 1 pregunta | `audio_choice` |
| L3 听力 3 | 21–30 (10) | texto (un hablante) y pregunta, en audio | 1 de 3 respuestas impresas | 21–28 una pregunta por texto; 29–30 comparten texto | `audio_choice` |
| R1 阅读 1 | 31–40 (10) | frase | su respuesta o continuación, de un banco | grupo 1 (31–35): 6 opciones A–F, el ejemplo gasta una; grupo 2 (36–40): 5 opciones A–E | `bank_match` |
| R2 阅读 2 | 41–50 (10) | frase (41–45) o minidiálogo A/B (46–50) con （ ） | palabra del banco | dos grupos de 6 palabras A–F; el ejemplo de cada uno gasta una | `bank_fill` |
| R3 阅读 3 | 51–60 (10) | texto corto y pregunta con ★ | 1 de 3 respuestas | 51–56 una pregunta por texto; 57–58 y 59–60 comparten texto | `passage_choice` |
| W1 书写 1 | 61–65 (5) | frase con un hueco （ ） y el pinyin del carácter encima | escribir a mano el carácter | 1 pregunta | `handwrite` |
| W2 书写 2 | 66–70 (5) | una palabra | escribir una frase con ella (造句) | 1 pregunta | `sentence` |

Observaciones:
- Ninguna parte se responde con ✓/✗.
- En L1, R1 y R2 cada opción se usa como mucho una vez por grupo.
- 书写 2 no tiene una única respuesta correcta. En el examen real la corrige un examinador.
  El simulacro la corrige con una regla explícita: la frase contiene la palabra, tiene al
  menos tres caracteres más que ella, acaba en 。, ！ o ？ y solo lleva caracteres y
  puntuación chinos. El resultado lo dice, y enseña la frase de referencia.

## Audio de 听力 (medido en el mp3)

Método: `ffmpeg silencedetect` a −35 dB con silencios de 0,8 s o más, y whisper
(`large-v3-turbo`) en el tramo 1 285–1 430 s para saber qué se dice en el bloque compartido.

| Tramo | Segundos | Contenido |
|---|---|---|
| Inicio | 1,9–28,9 | sintonía |
| Saludo e instrucción general | 30,1–58,8 | |
| Instrucción de L1 | 60,1–72,0 | |
| Ejemplo de L1 | 73,2–90,9 | dos reproducciones y 6,2 s |
| Aviso «第1到5题» | 97,1–100,2 | seguido de 3,2 s |
| Ítems 1–5 | 103,4–215,0 | número, reproducción, pausa, reproducción, pausa |
| Aviso «第6到10题» | 221,3–224,5 | seguido de 3,2 s: el grupo 2 tiene su propio aviso |
| Ítems 6–10 | 227,8–345,8 | |
| Instrucción de L2 | 352,0–364,4 | |
| Ejemplo de L2 | 365,5–395,5 | diálogo + pregunta, dos veces, y 11,9 s |
| Aviso de inicio | 407,5–411,1 | seguido de 3,2 s |
| Ítems 11–20 | 414,3–871,3 | |
| Instrucción de L3 | 883,5–896,3 | |
| Ejemplo de L3 | 897,5–923,5 | texto + pregunta, dos veces, y 12,3 s |
| Aviso de inicio | 935,7–938,7 | seguido de 3,1 s |
| Ítems 21–28 | 941,9–1 282,6 | |
| Aviso «第29到30题是根据下面一段话» | 1 294,8–1 299,8 | seguido de 1,2 s |
| Bloque 29–30 | 1 301,0–1 412,2 | texto, 2,1 s, nº 29 y pregunta, 12,2 s, nº 30 y pregunta, 12,2 s; y el bloque otra vez |
| Cierre | 1 424,5–1 426,9 | |
| Silencio final | 1 426,9–1 447,7 | |

| Parte | Veces que suena | Pausa entre reproducciones | Pausa entre texto y pregunta | Pausa tras el ítem |
|---|---|---|---|---|
| L1 | 2 | 2,2 s (2,1–2,3) | — | 6,2 s (6,1–6,3) |
| L2 | 2 | 2,2 s (2,1–2,4) | 2,2 s (2,0–2,3) | 12,2 s (12,1–12,2) |
| L3 | 2 | 2,1 s (2,1–2,4) | 2,1 s (2,0–2,2) | 12,2 s (12,2–12,3) |

En el bloque compartido, «pausa tras el ítem» es la que sigue a cada pregunta (12,2 s).
Duración total 1 447,7 s = 24:07,7 (la portada dice «约 23 分钟»). El tope del simulacro es 25 minutos.
