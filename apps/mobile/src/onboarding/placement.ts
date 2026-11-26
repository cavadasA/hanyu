import { placeFromDiagnostic as placeLevels } from '@hanyu/domain';
import type { DiagnosticAnswer } from './DiagnosticStep';

/**
 * Niveles que la app ofrece hoy: los que tienen diccionario, gramática y
 * unidades. Añadir uno es contenido más esta lista.
 */
export const OFFERED_LEVELS = [1, 2, 3] as const;
export type OfferedLevel = (typeof OFFERED_LEVELS)[number];

/**
 * Ubicación con el diagnóstico multinivel (Plan 16): las reglas son las del
 * dominio (`placeFromDiagnostic` de @hanyu/domain); aquí se pone a cada
 * respuesta el nivel de su palabra. Las palabras sin nivel conocido no cuentan.
 */
export function placeFromDiagnostic(
  answers: DiagnosticAnswer[],
  levelOf: (wordId: number) => number | undefined,
): OfferedLevel {
  const withLevel = answers.flatMap((entry) => {
    const level = levelOf(entry.word_id);
    return level === undefined ? [] : [{ level, known: entry.known }];
  });
  return placeLevels(withLevel, OFFERED_LEVELS) as OfferedLevel;
}
