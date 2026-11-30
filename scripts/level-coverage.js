// Cobertura mínima por nivel (Plan 17): cuánto contenido hay de cada tipo en cada
// nivel del sílabo frente a lo que pide el plan maestro multinivel. Las piezas de
// STRICT rompen la build si les falta algo, como el modo `complete` del catálogo
// de lecturas; las demás sólo se informan hasta que su plan las cierre.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defaultSeedDir, syllabusLevels } from './lib/corpus-levels.js';
import { listExamForms } from './lib/exam.js';
import { MIN_EXERCISES_PER_UNIT, unitsWithoutExercises } from './lib/unit-exercises.js';

/** Cifras de partida del plan maestro (docs/PLAN_MAESTRO_MULTINIVEL.md, Plan 17). */
export const LEVEL_TARGETS = {
  // Plan 20: igualadas con HSK 2 por decisión del usuario (el mínimo era 30 y 40).
  readings: { 1: 48, 2: 48, 3: 48 },
  communicative: 16,
  // Doce ejercicios por unidad: sesiones de 5 y «Otra ronda» sin repetir (30-11-2026).
  exercises_per_unit: MIN_EXERCISES_PER_UNIT,
  exam_forms: 3,
};

/**
 * Piezas cuya cobertura ya es obligatoria. El Plan 20 cerró las lecturas; el
 * Plan 19, las tareas comunicativas y los ejercicios, y la prueba integral de
 * noviembre de 2026, los ejercicios por unidad (doce desde el 30-11-2026).
 */
export const STRICT = ['readings', 'communicative', 'exercises', 'exercises_per_unit'];

const LABELS = {
  readings: 'lecturas',
  communicative: 'tareas comunicativas',
  exercises: 'ejercicios (unidades)',
  exercises_per_unit: `ejercicios ≥${MIN_EXERCISES_PER_UNIT}/unidad`,
  exam_forms: 'simulacro (formas)',
};
const MAX_LISTED = 8;

const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const listFile = (seedDir, name) => (existsSync(join(seedDir, name)) ? readJson(join(seedDir, name)) : []);
const dirPieces = (seedDir, name) => {
  const dir = join(seedDir, name);
  return existsSync(dir)
    ? readdirSync(dir).filter(file => file.endsWith('.json')).map(file => readJson(join(dir, file)))
    : [];
};

/**
 * Una fila por nivel y tipo de pieza. Los ejercicios cuentan unidades: `target` son
 * las unidades del nivel con palabras y `missing`, las que no tienen ningún ejercicio
 * (`exercises`) o tienen menos de los que pide `exercises_per_unit`.
 */
export function levelCoverage(seedDir = defaultSeedDir) {
  const readings = dirPieces(seedDir, 'readings');
  const tasks = dirPieces(seedDir, 'communicative');
  const exercises = dirPieces(seedDir, 'exercises');
  const units = listFile(seedDir, 'units.json');

  return syllabusLevels(seedDir).flatMap(level => {
    const withWords = units.filter(unit => unit.hsk_level === level && unit.word_ids?.length > 0);
    // La regla de la sesión de ejercicios: mismo nivel, y su unit_code o una de sus palabras.
    const unpractised = unitsWithoutExercises(units, exercises, level).map(unit => unit.code);
    const shallow = unitsWithoutExercises(units, exercises, level, LEVEL_TARGETS.exercises_per_unit)
      .map(unit => unit.code);
    return [
      {
        level,
        piece: 'readings',
        have: readings.filter(reading => reading.hsk_level === level).length,
        target: LEVEL_TARGETS.readings[level] ?? 0,
        missing: [],
      },
      {
        level,
        piece: 'communicative',
        have: tasks.filter(task => task.hsk_level === level).length,
        target: LEVEL_TARGETS.communicative,
        missing: [],
      },
      {
        level,
        piece: 'exercises',
        have: withWords.length - unpractised.length,
        target: withWords.length,
        missing: unpractised,
      },
      {
        level,
        piece: 'exercises_per_unit',
        have: withWords.length - shallow.length,
        target: withWords.length,
        missing: shallow,
      },
      {
        level,
        piece: 'exam_forms',
        have: listExamForms(level, join(seedDir, 'exam')).length,
        target: LEVEL_TARGETS.exam_forms,
        missing: [],
      },
    ];
  });
}

export function coverageGaps(rows) {
  return rows.filter(row => row.have < row.target);
}

export function formatCoverage(rows) {
  return rows.map(row => {
    const count = `HSK ${row.level}  ${LABELS[row.piece].padEnd(20)} ${row.have}/${row.target}`;
    if (row.have >= row.target) return `${count}  completo`;
    const listed = row.missing.length > 0
      ? `: ${row.missing.slice(0, MAX_LISTED).join(', ')}${row.missing.length > MAX_LISTED ? ', …' : ''}`
      : '';
    return `${count}  faltan ${row.target - row.have}${listed}`;
  }).join('\n');
}

if (process.argv[1] && process.argv[1].endsWith('level-coverage.js')) {
  const rows = levelCoverage();
  console.log(`Cobertura mínima por nivel (estrictas: ${STRICT.join(', ') || 'ninguna'}):\n${formatCoverage(rows)}`);
  const gaps = coverageGaps(rows);
  console.log(`\n${gaps.length} huecos.`);
  if (gaps.some(gap => STRICT.includes(gap.piece))) process.exit(1);
}
