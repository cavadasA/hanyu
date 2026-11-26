import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadExercises, validateBank } from './build-exercises.js';
import { defaultSeedDir, syllabusLevels } from './lib/corpus-levels.js';
import { exerciseCoversUnit, unitsWithoutExercises } from './lib/unit-exercises.js';

describe('banco de ejercicios', () => {
  it('carga un fichero por ejercicio con slug único', () => {
    const exercises = loadExercises();
    const slugs = exercises.map((exercise) => exercise.slug);

    expect(exercises.length).toBeGreaterThan(0);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('tiene al menos seis ejercicios por combinación nivel y tipo', () => {
    const exercises = loadExercises();
    const counts = new Map();

    for (const exercise of exercises) {
      const key = `${exercise.hsk_level}:${exercise.type}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    for (const level of [1, 2, 3]) {
      for (const type of ['fill_blank', 'multiple_choice', 'reorder', 'dictation', 'matching']) {
        expect(counts.get(`${level}:${type}`) ?? 0).toBeGreaterThanOrEqual(6);
      }
    }
  });

  it('todo el banco pasa los validadores', () => {
    expect(validateBank().filter((entry) => entry.issues.length > 0)).toEqual([]);
  });

  it('cada unidad con palabras tiene ejercicios propios, con la regla de la sesión de ejercicios', () => {
    const units = JSON.parse(readFileSync(join(defaultSeedDir, 'units.json'), 'utf8'));
    const exercises = loadExercises();
    for (const level of syllabusLevels()) {
      expect(unitsWithoutExercises(units, exercises, level).map((unit) => unit.code), `HSK ${level}`).toEqual([]);
    }
  });

  it('un ejercicio cubre una unidad sólo en su nivel, por unit_code o por palabra objetivo', () => {
    const unit = { code: '2.1.1', hsk_level: 1, word_ids: [7] };
    expect(exerciseCoversUnit({ hsk_level: 2, unit_code: '2.1.1', target_word_id: 9 }, unit)).toBe(false);
    expect(exerciseCoversUnit({ hsk_level: 1, unit_code: '2.1.1', target_word_id: 9 }, unit)).toBe(true);
    expect(exerciseCoversUnit({ hsk_level: 1, unit_code: '4.1', target_word_id: 7 }, unit)).toBe(true);
    expect(unitsWithoutExercises([unit, { code: '1.1', hsk_level: 1, word_ids: [] }], [], 1)).toEqual([unit]);
  });
});
