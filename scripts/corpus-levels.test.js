import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { levelDeclarationIssues, syllabusLevels } from './lib/corpus-levels.js';

let seedDir;
beforeEach(() => {
  seedDir = mkdtempSync(join(tmpdir(), 'hanyu-corpus-levels-'));
});
afterEach(() => {
  rmSync(seedDir, { recursive: true, force: true });
});

describe('syllabusLevels', () => {
  it('son los niveles con lista de palabras: hsk<n>-words.json, en orden numérico', () => {
    for (const name of ['hsk10-words.json', 'hsk2-words.json', 'hsk1-words.json', 'hsk-characters.json']) {
      writeFileSync(join(seedDir, name), '[]');
    }
    expect(syllabusLevels(seedDir)).toEqual([1, 2, 10]);
  });

  it('en el repositorio, HSK 1, 2 y 3', () => {
    expect(syllabusLevels()).toEqual([1, 2, 3]);
  });
});

/** Un corpus mínimo de HSK 1 y 2 en el que cada colección tiene una pieza bien declarada. */
function writeCorpus(overrides = {}) {
  const write = (path, value) => {
    mkdirSync(join(seedDir, path, '..'), { recursive: true });
    writeFileSync(join(seedDir, path), JSON.stringify(value));
  };
  const files = {
    'hsk1-words.json': [],
    'hsk2-words.json': [],
    'hsk-characters.json': [{ hanzi: '我', hsk_level: 1, handwriting: true }],
    'grammar-points.json': [{ code: '1.1', hsk_level: 1 }],
    'grammar/1-1.1.json': { code: '1.1', hsk_level: 1 },
    'grammar-prerequisites.json': [{ code: '2.1', hsk_level: 2, requires_code: '1.1', requires_level: 1 }],
    'units.json': [{ code: 'U1', hsk_level: 1 }],
    'reading-series.json': [{ code: 'casa', hsk_level: 2 }],
    'readings/casa-01.json': { slug: 'casa-01', hsk_level: 2 },
    'communicative/2-01-x.json': { slug: '2-01-x', hsk_level: 2 },
    'exercises/l1-x.json': { slug: 'l1-x', hsk_level: 1 },
    'exercises-pool.json': [{ type: 'fill_blank', hsk_level: 1 }],
    ...overrides,
  };
  for (const [path, value] of Object.entries(files)) write(path, value);
  mkdirSync(join(seedDir, 'exam', 'hsk2', 'A'), { recursive: true });
}

describe('levelDeclarationIssues', () => {
  it('un corpus en el que cada pieza declara un nivel del sílabo → []', () => {
    writeCorpus();
    expect(levelDeclarationIssues(seedDir)).toEqual([]);
  });

  it('una unidad sin hsk_level → issue con la colección y el código', () => {
    writeCorpus({ 'units.json': [{ code: 'U1', hsk_level: 1 }, { code: 'U2' }] });
    expect(levelDeclarationIssues(seedDir)).toEqual([
      { collection: 'units.json', id: 'U2', detail: 'hsk_level undefined' },
    ]);
  });

  it('una lectura de un nivel que no está en el sílabo → issue', () => {
    writeCorpus({ 'readings/casa-01.json': { slug: 'casa-01', hsk_level: 5 } });
    expect(levelDeclarationIssues(seedDir)).toEqual([
      { collection: 'readings', id: 'casa-01', detail: 'hsk_level 5' },
    ]);
  });

  it('un prerrequisito cuyo requisito no declara nivel → issue', () => {
    writeCorpus({ 'grammar-prerequisites.json': [{ code: '2.1', hsk_level: 2, requires_code: '1.1' }] });
    expect(levelDeclarationIssues(seedDir)).toEqual([
      { collection: 'grammar-prerequisites.json', id: '2.1 → 1.1', detail: 'requires_level undefined' },
    ]);
  });

  it('una carpeta de simulacro de un nivel sin sílabo, o mal nombrada → issue', () => {
    writeCorpus();
    mkdirSync(join(seedDir, 'exam', 'hsk7'));
    expect(levelDeclarationIssues(seedDir)).toEqual([{ collection: 'exam', id: 'hsk7', detail: 'hsk_level 7' }]);
    mkdirSync(join(seedDir, 'exam', 'hsk-1'));
    expect(levelDeclarationIssues(seedDir)).toEqual([
      expect.objectContaining({ collection: 'exam', detail: expect.stringContaining('hsk-1') }),
    ]);
  });

  it('en el repositorio, toda pieza del corpus declara un nivel del sílabo', () => {
    expect(levelDeclarationIssues()).toEqual([]);
  });
});
