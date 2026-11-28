// Qué unidades tienen ejercicios propios, con la misma regla que la sesión de
// ejercicios (start_exercise_session, migración 2026112613): un ejercicio es de
// la unidad si es de su nivel y lleva su unit_code, o si su palabra objetivo es
// una de las palabras de la unidad. Los códigos de unidad se repiten entre
// niveles (`2.1.1` existe en HSK 1, 2 y 3), así que el nivel cuenta.

export function exerciseCoversUnit(exercise, unit) {
  if (exercise.hsk_level !== unit.hsk_level) return false;
  return exercise.unit_code === unit.code || (unit.word_ids ?? []).includes(exercise.target_word_id);
}

/** Ejercicios propios que necesita cada unidad: con uno solo, la sesión se acaba en un minuto. */
export const MIN_EXERCISES_PER_UNIT = 3;

/**
 * Unidades del nivel con palabras y con menos de `minimum` ejercicios propios, en el
 * orden de `units`. Por defecto, las que no tienen ninguno.
 */
export function unitsWithoutExercises(units, exercises, level, minimum = 1) {
  return units
    .filter(unit => unit.hsk_level === level && unit.word_ids?.length > 0)
    .filter(unit => exercises.filter(exercise => exerciseCoversUnit(exercise, unit)).length < minimum);
}
