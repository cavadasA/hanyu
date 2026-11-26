// Niveles del corpus. Un nivel existe porque el repositorio tiene su lista oficial
// de palabras (server/db/seeds/hsk<n>-words.json): añadir HSK 4 es añadir contenido,
// no tocar código. Ningún validador debe llevar los niveles escritos a mano.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listExamLevels } from './exam.js';

const rootDir = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
export const defaultSeedDir = join(rootDir, 'server', 'db', 'seeds');

const WORDS_FILE = /^hsk([1-9]\d*)-words\.json$/;

/** Niveles del sílabo presentes en el repositorio, en orden. */
export function syllabusLevels(seedDir = defaultSeedDir) {
  return readdirSync(seedDir)
    .map(name => WORDS_FILE.exec(name))
    .filter(Boolean)
    .map(match => Number(match[1]))
    .sort((a, b) => a - b);
}

const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const listFile = (seedDir, name) => (existsSync(join(seedDir, name)) ? readJson(join(seedDir, name)) : []);
const dirFiles = (seedDir, name) => {
  const dir = join(seedDir, name);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter(file => file.endsWith('.json'))
    .sort()
    .map(file => ({ file: file.slice(0, -'.json'.length), value: readJson(join(dir, file)) }));
};

/**
 * Toda pieza del corpus declara su nivel, y es un nivel del sílabo. Las palabras lo
 * declaran por su fichero (hsk<n>-words.json) y las formas del simulacro por su
 * carpeta (exam/hsk<n>/); el resto, con su campo. Sin excepciones ni valores por
 * defecto: una pieza que no lo declara rompe la build.
 */
export function levelDeclarationIssues(seedDir = defaultSeedDir) {
  const levels = syllabusLevels(seedDir);
  const issues = [];
  const check = (collection, id, value, field = 'hsk_level') => {
    if (!Number.isInteger(value) || !levels.includes(value)) {
      issues.push({ collection, id: String(id), detail: `${field} ${value}` });
    }
  };

  for (const entry of listFile(seedDir, 'hsk-characters.json')) check('hsk-characters.json', entry.hanzi, entry.hsk_level);
  for (const entry of listFile(seedDir, 'grammar-points.json')) check('grammar-points.json', entry.code, entry.hsk_level);
  for (const { file, value } of dirFiles(seedDir, 'grammar')) check('grammar', file, value.hsk_level);
  for (const entry of listFile(seedDir, 'grammar-prerequisites.json')) {
    const id = `${entry.code} → ${entry.requires_code}`;
    check('grammar-prerequisites.json', id, entry.hsk_level);
    check('grammar-prerequisites.json', id, entry.requires_level, 'requires_level');
  }
  for (const entry of listFile(seedDir, 'units.json')) check('units.json', entry.code, entry.hsk_level);
  for (const entry of listFile(seedDir, 'reading-series.json')) check('reading-series.json', entry.code, entry.hsk_level);
  for (const collection of ['readings', 'communicative', 'exercises']) {
    for (const { file, value } of dirFiles(seedDir, collection)) check(collection, value.slug ?? file, value.hsk_level);
  }
  listFile(seedDir, 'exercises-pool.json').forEach((entry, index) => check('exercises-pool.json', index, entry.hsk_level));

  try {
    for (const level of listExamLevels(join(seedDir, 'exam'))) check('exam', `hsk${level}`, level);
  } catch (error) {
    issues.push({ collection: 'exam', id: 'exam/', detail: error.message });
  }

  return issues;
}
