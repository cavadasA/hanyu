import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { syllabusLevels } from './lib/corpus-levels.js';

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
