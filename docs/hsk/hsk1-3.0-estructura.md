# HSK 1 con formato 3.0: estructura de la muestra oficial

Transcripción de la estructura del examen para el simulacro (Plan 18). Como con el HSK 2
(`hsk2-3.0-estructura.md`), de la muestra **solo se toma la estructura**: aquí no hay
ninguna pregunta, imagen, audio ni la clave, porque es material con copyright. El fichero
que lee el código es `server/db/seeds/exam/hsk1/structure.json`, y
`scripts/exam-structure-contract.test.js` comprueba que cuadra con lo de aquí.

## Fuentes

- **Página:** https://www.chinesetest.cn/syllabus, enlace «Sample Questions».
- **Zip oficial:** https://hsk-sample-1409982902.cos.ap-beijing.myqcloud.com/HSK3.0.zip
  (HTTP 200, 395 322 335 bytes, Last-Modified 9-sep-2026), consultado el 27-nov-2026.
  Del zip se leyeron por rangos solo tres ficheros:
  - `HSK/HSK（一级）样卷.pdf` (463 625 bytes), editado por el 中外语言交流合作中心, código H124169Z.
  - `HSK/HSK（一级）样卷答案.pdf`: clave; se usó solo para saber qué opción gasta el ejemplo de cada grupo.
  - `HSK/音频/HSK（一级）样卷.mp3`: 13:14,5 (794,5 s).

## Portada de la muestra

«HSK（一级）分两部分，共 40 题»:
- 听力: 20 preguntas, unos 12 minutos.
- 阅读: 20 preguntas, 20 minutos.

Después de 听力 hay 3 minutos para la hoja de respuestas. El examen dura unos 40 minutos,
incluidos 5 minutos para los datos del candidato. **No hay sección de 书写.**

## Partes

Todo texto impreso lleva pinyin encima, como en el HSK 2.

| Parte | Preguntas | Estímulo | Respuesta | Grupo | Tipo (`kind`) |
|---|---|---|---|---|---|
| L1 听力 1 | 1–5 (5) | frase en audio | 1 de 3 imágenes propias (A/B/C) | 1 pregunta; el ejemplo tiene su fila de 3 imágenes | `image_triple` |
| L2 听力 2 | 6–10 (5) | una pregunta en audio, no impresa | 1 de 3 respuestas impresas (A/B/C) | 1 pregunta; el ejemplo imprime la pregunta | `audio_choice` sin pregunta aparte |
| L3 听力 3 | 11–15 (5) | diálogo corto (2 turnos) | imagen del grupo | 6 imágenes A–F, el ejemplo gasta una | `image_match` |
| L4 听力 4 | 16–20 (5) | frase o texto corto y pregunta, en audio | 1 de 3 respuestas impresas | 1 pregunta | `audio_choice` |
| R1 阅读 1 | 21–25 (5) | frase impresa | imagen del grupo | 6 imágenes A–F, el ejemplo gasta una | `image_match` |
| R2 阅读 2 | 26–30 (5) | pregunta o frase | su respuesta, de un banco | 6 respuestas A–F, el ejemplo gasta una | `bank_match` |
| R3 阅读 3 | 31–35 (5) | frase o minidiálogo A/B con （ ） | palabra del banco | 6 palabras A–F, el ejemplo gasta una | `bank_fill` |
| R4 阅读 4 | 36–40 (5) | frase corta y pregunta con ★ | 1 de 3 respuestas impresas | 1 pregunta | `passage_choice` |

Observaciones:
- Ninguna parte se responde con ✓/✗.
- En L3, R1, R2 y R3 cada opción se usa como mucho una vez.

## Audio de 听力 (medido en el mp3)

Método: `ffmpeg silencedetect` a −35 dB con silencios de 0,8 s o más. Los segundos son del
mp3; las medianas, sobre los 5 ítems de cada parte.

| Tramo | Segundos | Contenido |
|---|---|---|
| Inicio | 1,6–28,6 | sintonía |
| Saludo e instrucción general | 30,7–54,7 | |
| Instrucción de L1 | 55,9–73,8 | parte, tarea, «cada pregunta dos veces», «例如» |
| Ejemplo de L1 | 77,5–83,4 | dos reproducciones y 10,2 s de pausa |
| Aviso de inicio | 93,6–96,1 | seguido de 3,4 s |
| Ítems 1–5 | 99,4–172,2 | número, reproducción, pausa, reproducción, pausa |
| Instrucción de L2 | 182,5–194,2 | |
| Ejemplo de L2 | 195,5–202,1 | dos reproducciones y 15,1 s |
| Aviso de inicio | 217,2–219,5 | seguido de 3,2 s |
| Ítems 6–10 | 222,6–321,1 | la pregunta sola, dos veces |
| Instrucción de L3 | 336,1–349,1 | |
| Ejemplo de L3 | 350,2–360,6 | diálogo dos veces y 15,3 s |
| Aviso de inicio | 375,8–378,4 | seguido de 3,2 s |
| Ítems 11–15 | 381,6–519,2 | |
| Instrucción de L4 | 534,4–547,3 | |
| Ejemplo de L4 | 548,3–571,2 | texto + pregunta, dos veces, y 15,1 s |
| Aviso de inicio | 586,3–589,9 | seguido de 3,3 s |
| Ítems 16–20 | 593,2–756,4 | cada reproducción es el texto + la pregunta |
| Cierre | 771,9–774,3 | |
| Silencio final | 774,3–794,5 | |

| Parte | Veces que suena | Pausa entre reproducciones | Pausa entre texto y pregunta | Pausa tras el ítem |
|---|---|---|---|---|
| L1 | 2 | 2,0 s (1,9–2,3) | — | 10,3 s (10,1–10,4) |
| L2 | 2 | 2,0 s (2,0–2,1) | — | 15,0 s (15,0–15,1) |
| L3 | 2 | 2,3 s (2,1–2,6) | — | 15,1 s (14,9–15,9) |
| L4 | 2 | 2,1 s (2,0–2,2) | 2,2 s (2,0–2,3) | 15,4 s (15,2–15,6) |

Cada ítem empieza con su número leído en voz alta. Duración total 794,5 s = 13:14,5 (la
portada dice «约 12 分钟»). El tope del simulacro es 14 minutos.
