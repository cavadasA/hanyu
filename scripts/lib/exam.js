// Contenido del simulacro en el repositorio:
//   server/db/seeds/exam/hsk<n>/                    una carpeta por nivel; nada más bajo exam/
//   server/db/seeds/exam/hsk<n>/structure.json      estructura del nivel (formato 3.0, su 样卷)
//   server/db/seeds/exam/hsk<n>/instructions.json   instrucciones de 听力, comunes a las formas
//   server/db/seeds/exam/hsk<n>/<forma>/<parte>-<nn>.json   un grupo por fichero
// Los grupos de una forma van en el orden de sus ficheros (L1-01, L2-01, L2-02…).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
export const seedDir = join(rootDir, 'server', 'db', 'seeds');
export const examDir = join(seedDir, 'exam');

const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const PART_ORDER = ['L1', 'L2', 'L3', 'R1', 'R2', 'R3', 'R4', 'W1', 'W2'];

/** La estructura de un nivel. Una carpeta de nivel sin structure.json es un error. */
export function loadExamStructure(level, dir = examDir) {
  const path = join(dir, `hsk${level}`, 'structure.json');
  if (!existsSync(path)) throw new Error(`exam/hsk${level}/ no tiene structure.json`);
  return readJson(path);
}

export function loadExamInstructions(level, dir = examDir) {
  return readJson(join(dir, `hsk${level}`, 'instructions.json'));
}

function groupOrder(file) {
  const [part, number] = file.replace(/\.json$/, '').split('-');
  return [PART_ORDER.indexOf(part), Number(number)];
}

export function loadExamForm(level, code, dir = examDir) {
  const formDir = join(dir, `hsk${level}`, code);
  const files = readdirSync(formDir)
    .filter(file => /^[LRW]\d-\d{2}\.json$/.test(file))
    .sort((left, right) => {
      const [a, b] = [groupOrder(left), groupOrder(right)];
      return a[0] - b[0] || a[1] - b[1];
    });
  return { code, level, groups: files.map(file => readJson(join(formDir, file))) };
}

/** Códigos de las formas de un nivel (directorios bajo exam/hsk<n>/), en orden. */
export function listExamForms(level, dir = examDir) {
  const levelDir = join(dir, `hsk${level}`);
  if (!existsSync(levelDir)) return [];
  return readdirSync(levelDir)
    .filter(entry => statSync(join(levelDir, entry)).isDirectory())
    .sort();
}

const LEVEL_DIR = /^hsk([1-9]\d*)$/;

/**
 * Niveles con simulacro: las carpetas hsk<n>/ de exam/, en orden. Cualquier otra
 * carpeta (hsk-1, HSK3…) es un error y no se salta: su contenido no se validaría.
 */
export function listExamLevels(dir = examDir) {
  if (!existsSync(dir)) return [];
  const folders = readdirSync(dir).filter(entry => statSync(join(dir, entry)).isDirectory());
  const wrong = folders.filter(entry => !LEVEL_DIR.test(entry));
  if (wrong.length > 0) {
    throw new Error(`Carpetas del simulacro que no son hsk<n>: ${wrong.join(', ')}`);
  }
  return folders.map(entry => Number(LEVEL_DIR.exec(entry)[1])).sort((a, b) => a - b);
}
