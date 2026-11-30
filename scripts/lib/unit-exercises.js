// Qué unidades tienen ejercicios propios, con la misma regla que la sesión de
// ejercicios (start_exercise_session, migración 2026112613): un ejercicio es de
// la unidad si es de su nivel y lleva su unit_code, o si su palabra objetivo es
// una de las palabras de la unidad. Los códigos de unidad se repiten entre
// niveles (`2.1.1` existe en HSK 1, 2 y 3), así que el nivel cuenta.
//
// Las dos listas no usan la misma numeración: `unit.word_ids` son índices desde 0
// en el corpus HSK 1 + 2 + 3 (import-syllabus.js; build-supabase-seed.js los lee
// como `corpus[index]` para unit_word), y `target_word_id` es un id desde 1
// (`corpus[id - 1]`). Compararlos tal cual desplazaba cada unidad una palabra.

/** Índice en el corpus, como los de `unit.word_ids`, de un `target_word_id`. */
export function corpusIndexOf(targetWordId) {
  return Number.isInteger(targetWordId) ? targetWordId - 1 : null;
}

export function exerciseCoversUnit(exercise, unit) {
  if (exercise.hsk_level !== unit.hsk_level) return false;
  return exercise.unit_code === unit.code ||
    (unit.word_ids ?? []).includes(corpusIndexOf(exercise.target_word_id));
}

/**
 * Ejercicios propios que necesita cada unidad. Con uno solo la sesión se acababa en un
 * minuto; con sesiones de 5 y «Otra ronda» sin repetir, hacen falta al menos 12.
 */
export const MIN_EXERCISES_PER_UNIT = 12;

/**
 * Unidades del nivel con palabras y con menos de `minimum` ejercicios propios, en el
 * orden de `units`. Por defecto, las que no tienen ninguno.
 */
export function unitsWithoutExercises(units, exercises, level, minimum = 1) {
  return units
    .filter(unit => unit.hsk_level === level && unit.word_ids?.length > 0)
    .filter(unit => exercises.filter(exercise => exerciseCoversUnit(exercise, unit)).length < minimum);
}

/**
 * Las unidades sin palabras (sólo patrones) sólo reciben ejercicios por su unit_code.
 * Las que ya tienen alguno necesitan al menos los de una sesión entera.
 */
export const MIN_EXERCISES_PER_PATTERN_UNIT = 5;

/** Unidades del nivel sin palabras, con algún ejercicio propio pero menos del mínimo. */
export function patternUnitsBelowMinimum(units, exercises, level, minimum = MIN_EXERCISES_PER_PATTERN_UNIT) {
  return units
    .filter(unit => unit.hsk_level === level && !(unit.word_ids?.length > 0))
    .map(unit => ({
      code: unit.code,
      count: exercises.filter(exercise => exercise.hsk_level === level && exercise.unit_code === unit.code).length,
    }))
    .filter(entry => entry.count > 0 && entry.count < minimum);
}
