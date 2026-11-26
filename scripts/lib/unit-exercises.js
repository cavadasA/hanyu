// Qué unidades tienen ejercicios propios, con la misma regla que la sesión de
// ejercicios (start_exercise_session, migración 2026112613): un ejercicio es de
// la unidad si es de su nivel y lleva su unit_code, o si su palabra objetivo es
// una de las palabras de la unidad. Los códigos de unidad se repiten entre
// niveles (`2.1.1` existe en HSK 1, 2 y 3), así que el nivel cuenta.

export function exerciseCoversUnit(exercise, unit) {
  if (exercise.hsk_level !== unit.hsk_level) return false;
  return exercise.unit_code === unit.code || (unit.word_ids ?? []).includes(exercise.target_word_id);
}

/** Unidades del nivel con palabras y sin ningún ejercicio propio, en el orden de `units`. */
export function unitsWithoutExercises(units, exercises, level) {
  return units
    .filter(unit => unit.hsk_level === level && unit.word_ids?.length > 0)
    .filter(unit => !exercises.some(exercise => exerciseCoversUnit(exercise, unit)));
}
