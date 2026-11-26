import type { DiagnosticAnswer } from './DiagnosticStep';

/**
 * Niveles que la app ofrece hoy: los que tienen diccionario, gramática y
 * unidades. Añadir uno es contenido más esta lista.
 */
export const OFFERED_LEVELS = [1, 2, 3] as const;
export type OfferedLevel = (typeof OFFERED_LEVELS)[number];

/** Palabras de HSK 1 reconocidas, de las 6 del diagnóstico, para empezar en HSK 2. */
const KNOWN_HSK1_TO_SKIP = 5;

/**
 * Ubicación con el diagnóstico de siempre (12 palabras de HSK 1 y 2): quien
 * reconoce casi todo HSK 1 empieza en HSK 2; el resto, en HSK 1. El diagnóstico
 * que abarca HSK 1–3 es del Plan 16.
 */
export function placeFromDiagnostic(
  answers: DiagnosticAnswer[],
  levelOf: (wordId: number) => number | undefined,
): 1 | 2 {
  const knownHsk1 = answers.filter((entry) => entry.known && levelOf(entry.word_id) === 1).length;
  return knownHsk1 >= KNOWN_HSK1_TO_SKIP ? 2 : 1;
}
