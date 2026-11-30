import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { coverageGaps, formatCoverage, levelCoverage, LEVEL_TARGETS, STRICT } from './level-coverage.js';

let seedDir;
beforeEach(() => {
  seedDir = mkdtempSync(join(tmpdir(), 'hanyu-level-coverage-'));
});
afterEach(() => {
  rmSync(seedDir, { recursive: true, force: true });
});

function write(path, value) {
  mkdirSync(join(seedDir, path, '..'), { recursive: true });
  writeFileSync(join(seedDir, path), JSON.stringify(value));
}

function smallCorpus() {
  write('hsk1-words.json', []);
  write('readings/a.json', { slug: 'a', hsk_level: 1 });
  write('readings/b.json', { slug: 'b', hsk_level: 1 });
  write('communicative/1-01-x.json', { slug: '1-01-x', hsk_level: 1 });
  write('units.json', [
    { code: 'U1', hsk_level: 1, word_ids: [1] },
    { code: 'U2', hsk_level: 1, word_ids: [2] },
    { code: 'U3', hsk_level: 1, word_ids: [] },
  ]);
  write('exercises/l1-x.json', { slug: 'l1-x', hsk_level: 1, unit_code: 'U1' });
  mkdirSync(join(seedDir, 'exam', 'hsk1', 'A'), { recursive: true });
}

describe('levelCoverage', () => {
  it('cuenta por nivel lecturas, tareas, unidades con ejercicio y formas del simulacro', () => {
    smallCorpus();
    expect(levelCoverage(seedDir)).toEqual([
      { level: 1, piece: 'readings', have: 2, target: 48, missing: [] },
      { level: 1, piece: 'communicative', have: 1, target: 16, missing: [] },
      { level: 1, piece: 'exercises', have: 1, target: 2, missing: ['U2'] },
      { level: 1, piece: 'exercises_per_unit', have: 0, target: 2, missing: ['U1', 'U2'] },
      { level: 1, piece: 'exam_forms', have: 1, target: 3, missing: [] },
    ]);
  });

  it('coverageGaps sólo devuelve las filas por debajo del objetivo', () => {
    const rows = [
      { level: 1, piece: 'readings', have: 30, target: 30, missing: [] },
      { level: 1, piece: 'exam_forms', have: 1, target: 3, missing: [] },
    ];
    expect(coverageGaps(rows)).toEqual([rows[1]]);
  });

  it('el informe dice qué falta, con las unidades sin ejercicio', () => {
    smallCorpus();
    const report = formatCoverage(levelCoverage(seedDir));
    expect(report).toContain('HSK 1  lecturas             2/48  faltan 46');
    expect(report).toContain('HSK 1  ejercicios (unidades) 1/2  faltan 1: U2');
    expect(report).toContain('HSK 1  simulacro (formas)   1/3  faltan 2');
  });

  // Plan 20: lecturas igualadas a HSK 2 en los tres niveles.
  it('los objetivos son los del plan maestro, con las lecturas igualadas a 48', () => {
    expect(LEVEL_TARGETS).toEqual({
      readings: { 1: 48, 2: 48, 3: 48 },
      communicative: 16,
      exercises_per_unit: 12,
      exam_forms: 3,
    });
  });

  // La estrictez es por pieza: el Plan 20 cierra las lecturas y el Plan 19, las
  // tareas comunicativas y los ejercicios; el simulacro sigue en modo informe.
  it('lecturas, tareas, ejercicios y ejercicios por unidad son estrictos; el simulacro, de momento, informe', () => {
    expect(STRICT).toEqual(['readings', 'communicative', 'exercises', 'exercises_per_unit']);
  });

  // Los códigos de unidad se repiten entre niveles; la sesión de ejercicios
  // (start_exercise_session) exige el mismo nivel y acepta la palabra objetivo.
  it('una unidad sólo cuenta como practicada con ejercicios de su nivel, por código o por palabra', () => {
    write('hsk1-words.json', []);
    write('hsk2-words.json', []);
    write('units.json', [
      { code: '2.1.1', hsk_level: 1, word_ids: [6] },
      { code: '4.1', hsk_level: 1, word_ids: [7] },
    ]);
    // word_ids son índices desde 0; target_word_id, ids desde 1: el índice 7 es el id 8.
    write('exercises/l2-x.json', { slug: 'l2-x', hsk_level: 2, unit_code: '2.1.1', target_word_id: 9 });
    write('exercises/l1-y.json', { slug: 'l1-y', hsk_level: 1, unit_code: '9.9', target_word_id: 8 });

    const row = levelCoverage(seedDir).find(r => r.level === 1 && r.piece === 'exercises');
    expect(row).toEqual({ level: 1, piece: 'exercises', have: 1, target: 2, missing: ['2.1.1'] });
  });

  // La prueba integral de noviembre: una unidad con un solo ejercicio se acaba en
  // un minuto. Con sesiones de 5 y «Otra ronda» sin repetir, cada unidad necesita
  // al menos 12 (decisión del usuario, 30-11-2026).
  it('cuenta las unidades con al menos doce ejercicios propios, con la misma regla', () => {
    write('hsk1-words.json', []);
    write('hsk2-words.json', []);
    write('units.json', [
      { code: '2.1.1', hsk_level: 1, word_ids: [7, 8] },
      { code: '4.1', hsk_level: 1, word_ids: [9] },
    ]);
    // 2.1.1: diez por código y dos por palabra (índice 7 = id 8) → 12.
    for (let i = 0; i < 10; i += 1) {
      write(`exercises/l1-a${i}.json`, { slug: `l1-a${i}`, hsk_level: 1, unit_code: '2.1.1', target_word_id: 1 });
    }
    write('exercises/l1-b0.json', { slug: 'l1-b0', hsk_level: 1, unit_code: '9.9', target_word_id: 8 });
    write('exercises/l1-b1.json', { slug: 'l1-b1', hsk_level: 1, unit_code: '9.9', target_word_id: 9 });
    // 4.1: once de HSK 1 y dos de HSK 2, que no cuentan → 11.
    for (let i = 0; i < 11; i += 1) {
      write(`exercises/l1-c${i}.json`, { slug: `l1-c${i}`, hsk_level: 1, unit_code: '4.1', target_word_id: 1 });
    }
    write('exercises/l2-e.json', { slug: 'l2-e', hsk_level: 2, unit_code: '4.1', target_word_id: 10 });
    write('exercises/l2-f.json', { slug: 'l2-f', hsk_level: 2, unit_code: '4.1', target_word_id: 10 });

    const rows = levelCoverage(seedDir);
    const row = rows.find(r => r.level === 1 && r.piece === 'exercises_per_unit');
    expect(row).toEqual({ level: 1, piece: 'exercises_per_unit', have: 1, target: 2, missing: ['4.1'] });
    expect(formatCoverage(rows)).toContain('HSK 1  ejercicios ≥12/unidad 1/2  faltan 1: 4.1');
  });

  it('en el repositorio, cada nivel del sílabo tiene su informe y las piezas estrictas no tienen huecos', () => {
    const rows = levelCoverage();
    console.log(`\nCobertura mínima por nivel (estrictas: ${STRICT.join(', ') || 'ninguna'}):\n${formatCoverage(rows)}`);
    expect([...new Set(rows.map(row => row.level))]).toEqual([1, 2, 3]);
    expect(coverageGaps(rows).filter(row => STRICT.includes(row.piece))).toEqual([]);
  });
});
