import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadExercises, validateBank } from './build-exercises.js';
import { defaultSeedDir, syllabusLevels } from './lib/corpus-levels.js';
import {
  exerciseCoversUnit,
  MIN_EXERCISES_PER_PATTERN_UNIT,
  MIN_EXERCISES_PER_UNIT,
  patternUnitsBelowMinimum,
  unitsWithoutExercises,
} from './lib/unit-exercises.js';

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

  // Prueba integral de noviembre de 2026: con un solo ejercicio la sesión de una
  // unidad se acababa en un minuto. Con sesiones de 5 y «Otra ronda» sin repetir,
  // hacen falta al menos 12 por unidad.
  it('cada unidad con palabras tiene al menos doce ejercicios propios', () => {
    const units = JSON.parse(readFileSync(join(defaultSeedDir, 'units.json'), 'utf8'));
    const exercises = loadExercises();
    expect(MIN_EXERCISES_PER_UNIT).toBe(12);
    for (const level of syllabusLevels()) {
      const shallow = unitsWithoutExercises(units, exercises, level, MIN_EXERCISES_PER_UNIT);
      expect(shallow.map((unit) => unit.code), `HSK ${level}`).toEqual([]);
    }
  });

  // Las unidades sin palabras (sólo patrones) sólo cuentan por unit_code. Si ya tienen
  // ejercicios, al menos los de una sesión entera, 5; si no, la sesión se rellena
  // con otras unidades del nivel.
  it('cada unidad sin palabras que ya tiene ejercicios tiene al menos cinco', () => {
    const units = JSON.parse(readFileSync(join(defaultSeedDir, 'units.json'), 'utf8'));
    const exercises = loadExercises();
    expect(MIN_EXERCISES_PER_PATTERN_UNIT).toBe(5);
    for (const level of syllabusLevels()) {
      const short = patternUnitsBelowMinimum(units, exercises, level).map((entry) => `${entry.code} (${entry.count})`);
      expect(short, `HSK ${level}`).toEqual([]);
    }
  });

  it('una unidad de patrones sólo cuenta los ejercicios de su nivel con su código', () => {
    const units = [{ code: '4.1', hsk_level: 1, word_ids: [] }, { code: '5.1', hsk_level: 1, word_ids: [] }];
    const exercises = [
      ...Array.from({ length: 4 }, () => ({ hsk_level: 1, unit_code: '4.1' })),
      { hsk_level: 2, unit_code: '4.1' },
    ];
    expect(patternUnitsBelowMinimum(units, exercises, 1)).toEqual([{ code: '4.1', count: 4 }]);
  });

  // Una unidad con doce ejercicios del mismo tipo cansa igual que una con uno: al
  // menos tres tipos, y alguno de ordenar o emparejar para producir.
  it('cada unidad con palabras mezcla al menos tres tipos, con reorder o matching', () => {
    const units = JSON.parse(readFileSync(join(defaultSeedDir, 'units.json'), 'utf8'));
    const exercises = loadExercises();
    const poor = [];
    for (const unit of units.filter((entry) => entry.word_ids?.length > 0)) {
      const types = new Set(exercises.filter((exercise) => exerciseCoversUnit(exercise, unit)).map((exercise) => exercise.type));
      if (types.size < 3 || !(types.has('reorder') || types.has('matching'))) {
        poor.push(`HSK ${unit.hsk_level} ${unit.code}: ${[...types].join(', ')}`);
      }
    }
    expect(poor).toEqual([]);
  });

  it('con el corpus real, la palabra objetivo se busca en la unidad con su índice desde 0', () => {
    const units = JSON.parse(readFileSync(join(defaultSeedDir, 'units.json'), 'utf8'));
    const hsk1 = JSON.parse(readFileSync(join(defaultSeedDir, 'hsk1-words.json'), 'utf8'));
    const unit = units.find((entry) => entry.code === '2.1.1' && entry.hsk_level === 1);
    const id = (hanzi) => hsk1.findIndex((word) => word.hanzi === hanzi) + 1;
    expect(unit.title).toBe('方位名词');
    expect(exerciseCoversUnit({ hsk_level: 1, unit_code: '9.9', target_word_id: id('外') }, unit)).toBe(true);
    expect(exerciseCoversUnit({ hsk_level: 1, unit_code: '9.9', target_word_id: id('同学') }, unit)).toBe(false);
  });

  it('una unidad con dos ejercicios propios no llega al mínimo', () => {
    const unit = { code: '4.1', hsk_level: 1, word_ids: [7] };
    const two = [
      { hsk_level: 1, unit_code: '4.1', target_word_id: 1 },
      { hsk_level: 1, unit_code: '9.9', target_word_id: 8 },
      { hsk_level: 2, unit_code: '4.1', target_word_id: 7 },
    ];
    expect(unitsWithoutExercises([unit], two, 1, 3)).toEqual([unit]);
    expect(unitsWithoutExercises([unit], [...two, { hsk_level: 1, unit_code: '4.1', target_word_id: 2 }], 1, 3)).toEqual([]);
  });

  // units.json guarda word_ids como índices desde 0 en el corpus (import-syllabus.js,
  // y así los lee build-supabase-seed.js para unit_word); target_word_id es un id
  // desde 1 (corpus[id - 1]). La palabra de índice 7 es la de id 8.
  it('un ejercicio cubre una unidad sólo en su nivel, por unit_code o por palabra objetivo', () => {
    const unit = { code: '2.1.1', hsk_level: 1, word_ids: [7] };
    expect(exerciseCoversUnit({ hsk_level: 2, unit_code: '2.1.1', target_word_id: 9 }, unit)).toBe(false);
    expect(exerciseCoversUnit({ hsk_level: 1, unit_code: '2.1.1', target_word_id: 9 }, unit)).toBe(true);
    expect(exerciseCoversUnit({ hsk_level: 1, unit_code: '4.1', target_word_id: 8 }, unit)).toBe(true);
    expect(exerciseCoversUnit({ hsk_level: 1, unit_code: '4.1', target_word_id: 7 }, unit)).toBe(false);
    expect(unitsWithoutExercises([unit, { code: '1.1', hsk_level: 1, word_ids: [] }], [], 1)).toEqual([unit]);
  });
});
