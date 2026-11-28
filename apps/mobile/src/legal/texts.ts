// Copia de docs/legal/*.md, que es la fuente. legal.test.tsx exige que
// coincidan: si cambias uno, cambia el otro.
export type LegalDoc = 'privacidad' | 'terminos';

export const LEGAL_TITLES: Record<LegalDoc, string> = {
  privacidad: 'Política de privacidad',
  terminos: 'Términos de uso',
};

export const LEGAL_TEXTS: Record<LegalDoc, string> = {
  privacidad: `# Política de privacidad

> **Borrador pendiente de revisión.** Este texto debe revisarlo un profesional antes de publicar la app. Los datos entre corchetes ([RESPONSABLE], [CORREO DE CONTACTO], [DOMICILIO]) hay que completarlos.

Última actualización: [FECHA].

## Quién trata tus datos

El responsable del tratamiento es [RESPONSABLE], con domicilio en [DOMICILIO]. Puedes escribirnos a [CORREO DE CONTACTO] para cualquier cuestión sobre tus datos.

## Qué datos tratamos

- **Datos de la cuenta:** tu correo electrónico y tu contraseña, que se guarda cifrada.
- **Datos de estudio:** las palabras y mazos que estudias, tus repasos y calificaciones, los ejercicios, las lecturas, los simulacros, tus ajustes (como la fecha del examen) y tu progreso.
- **Respuestas de expresión:** el texto que escribes en las tareas comunicativas, cuando pides que se corrija.
- **Audio de pronunciación:** la grabación de tu voz, sólo cuando haces un ejercicio de pronunciación y lo envías a evaluar.

No usamos publicidad ni vendemos tus datos.

## Para qué los usamos

- Para crear tu cuenta y que puedas entrar desde tus dispositivos.
- Para preparar tu plan de estudio diario y programar los repasos.
- Para corregir tus respuestas y tu pronunciación.
- Para mostrarte tu progreso.

La base legal es la ejecución del contrato de uso de la app que aceptas al registrarte.

## Con quién los compartimos

Sólo con los proveedores que necesitamos para que la app funcione, y que los tratan por cuenta nuestra:

- **Supabase:** alojamiento de la base de datos, la autenticación y los archivos.
- **Anthropic:** corrección de las tareas comunicativas (sólo el texto de tu respuesta y el enunciado).
- **Microsoft (Azure Speech):** evaluación de la pronunciación (sólo el audio del ejercicio).
- **Apple:** el reconocimiento de voz del sistema, si lo activas.

Algunos de estos proveedores pueden tratar datos fuera del Espacio Económico Europeo; en ese caso se aplican las garantías que exige el RGPD, como las cláusulas contractuales tipo.

## Cuánto tiempo los guardamos

Mientras tengas la cuenta. Si la eliminas, borramos tus datos de estudio y tu cuenta en ese momento.

## Tus derechos

Puedes acceder a tus datos, rectificarlos, suprimirlos, oponerte a su tratamiento, limitarlo y pedir su portabilidad escribiendo a [CORREO DE CONTACTO]. También puedes eliminar tu cuenta y todos tus datos desde la app, en Tú → Cuenta → Eliminar cuenta.

Si crees que no hemos tratado bien tus datos, puedes reclamar ante la Agencia Española de Protección de Datos (www.aepd.es).

## Menores

La app no está dirigida a menores de 14 años.

## Cambios

Si cambiamos esta política, te lo diremos en la app antes de que el cambio se aplique.
`,
  terminos: `# Términos de uso

> **Borrador pendiente de revisión.** Este texto debe revisarlo un profesional antes de publicar la app. Los datos entre corchetes ([RESPONSABLE], [CORREO DE CONTACTO], [DOMICILIO]) hay que completarlos.

Última actualización: [FECHA].

## Quiénes somos

Hanyu es una app para aprender chino en español, de HSK 1 a HSK 3, y preparar el examen HSK de esos niveles, ofrecida por [RESPONSABLE], con domicilio en [DOMICILIO]. Contacto: [CORREO DE CONTACTO].

## Tu cuenta

- Para usar la app necesitas una cuenta con un correo y una contraseña.
- Eres responsable de mantener tu contraseña en secreto.
- Puedes eliminar tu cuenta cuando quieras desde Tú → Cuenta → Eliminar cuenta. Al hacerlo se borran tus datos de estudio y no se pueden recuperar.

## Uso de la app

- La app es para tu estudio personal. No puedes copiar, redistribuir ni vender su contenido (lecturas, audios, ejercicios, simulacros).
- No puedes intentar acceder a datos de otros usuarios ni alterar el funcionamiento del servicio.

## Contenido y resultados

- Los simulacros siguen el formato del HSK 3.0 (niveles 1 a 3), pero no son exámenes oficiales, y su resultado no garantiza el del examen real.
- Las correcciones automáticas (expresión escrita y pronunciación) son orientativas y pueden equivocarse.

## Precio

[PENDIENTE: modelo de pago, precio, prueba gratuita, renovación y cancelación.]

## Disponibilidad

Hacemos lo posible para que la app funcione sin interrupciones, pero puede haber cortes por mantenimiento o por causas ajenas a nosotros.

## Cambios en los términos

Si cambiamos estos términos, te lo diremos en la app antes de que el cambio se aplique. Si sigues usando la app después, entendemos que los aceptas.

## Ley aplicable

Estos términos se rigen por la ley española. Si eres consumidor, conservas los derechos que te reconoce la normativa de tu país de residencia.
`,
};
