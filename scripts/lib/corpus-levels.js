// Niveles del corpus. Un nivel existe porque el repositorio tiene su lista oficial
// de palabras (server/db/seeds/hsk<n>-words.json): añadir HSK 4 es añadir contenido,
// no tocar código. Ningún validador debe llevar los niveles escritos a mano.
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
