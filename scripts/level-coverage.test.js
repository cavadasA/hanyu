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
    expect(LEVEL_TARGETS).toEqual({ readings: { 1: 48, 2: 48, 3: 48 }, communicative: 16, exam_forms: 3 });
  });

  // La estrictez es por pieza: el Plan 20 cierra las lecturas; las demás piezas
  // siguen en modo informe hasta sus planes.
  it('las lecturas son estrictas y el resto, de momento, informe', () => {
    expect(STRICT).toEqual(['readings']);
  });

  it('en el repositorio, cada nivel del sílabo tiene su informe y las piezas estrictas no tienen huecos', () => {
    const rows = levelCoverage();
    console.log(`\nCobertura mínima por nivel (estrictas: ${STRICT.join(', ') || 'ninguna'}):\n${formatCoverage(rows)}`);
    expect([...new Set(rows.map(row => row.level))]).toEqual([1, 2, 3]);
    expect(coverageGaps(rows).filter(row => STRICT.includes(row.piece))).toEqual([]);
  });
});
