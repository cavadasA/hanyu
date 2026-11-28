//
// El camino por niveles (Plan 16): cuándo se sube de nivel, cómo acelera el
// plan con un examen de nivel superior, cuánto falta para ese examen y dónde
// ubica el diagnóstico. Son reglas, no pantallas: los números viven aquí, con
// sus tests, y la base sólo da los recuentos.

/**
 * Parte de las palabras del nivel con el reconocimiento asentado para subir.
 * «Asentado» es el criterio de las unidades: estabilidad de reconocimiento de
 * al menos `unit_completion_stability_days()` (21 días) o la palabra
 * suspendida porque el diagnóstico la dio por sabida.
 */
export const LEVEL_UP_WORD_RATIO = 0.8;

/** Parte de la gramática del nivel vista (estudiada) para subir: toda. */
export const LEVEL_UP_GRAMMAR_RATIO = 1;

/** Días antes del examen que el ritmo deja para repasar y hacer simulacros. */
export const EXAM_REVIEW_BUFFER_DAYS = 7;

/** Tope de palabras nuevas al día que el ritmo de examen puede pedir. */
export const EXAM_PACE_MAX_NEW_PER_DAY = 30;

/** Palabras del diagnóstico por nivel. */
export const DIAGNOSTIC_WORDS_PER_LEVEL = 6;

/** Palabras reconocidas de las seis para dar el nivel por superado. */
export const DIAGNOSTIC_PASS = 5;

/** Recuentos de un nivel para un usuario (RPC `level_mastery`). */
export interface LevelMastery {
  level: number;
  total_words: number;
  settled_words: number;
  /** Palabras ya introducidas: con estado distinto de nuevo, o suspendidas. */
  introduced_words: number;
  total_grammar: number;
  seen_grammar: number;
}

export interface LevelUpStatus {
  ready: boolean;
  words_needed: number;
  grammar_needed: number;
  /** Palabras asentadas que pide el umbral. */
  words_target: number;
}

export function levelUpStatus(mastery: LevelMastery): LevelUpStatus {
  const wordsTarget = Math.ceil(mastery.total_words * LEVEL_UP_WORD_RATIO);
  const grammarTarget = Math.ceil(mastery.total_grammar * LEVEL_UP_GRAMMAR_RATIO);
  const wordsNeeded = Math.max(0, wordsTarget - mastery.settled_words);
  const grammarNeeded = Math.max(0, grammarTarget - mastery.seen_grammar);
  return {
    ready: mastery.total_words > 0 && wordsNeeded === 0 && grammarNeeded === 0,
    words_needed: wordsNeeded,
    grammar_needed: grammarNeeded,
    words_target: wordsTarget,
  };
}

/**
 * El nivel al que se sube, o null. Se sube de uno en uno y sólo si el nivel
 * siguiente tiene palabras en la base: añadir HSK 4 es sólo contenido.
 */
export function nextLevelToPromote(current: number, masteries: LevelMastery[]): number | null {
  const here = masteries.find((mastery) => mastery.level === current);
  const next = masteries.find((mastery) => mastery.level === current + 1);
  if (!here || !next || next.total_words <= 0) return null;
  return levelUpStatus(here).ready ? current + 1 : null;
}

export interface ExamPace {
  new_per_day: number;
  /** El ajuste del usuario, que el ritmo no toca. */
  base_new_per_day: number;
  accelerated: boolean;
  /** false si ni con el tope da tiempo a introducir todo. */
  reachable: boolean;
  remaining_words: number;
  /** Días útiles: hasta el examen menos la semana de repaso, al menos 1. */
  days_left: number;
  exam_level: number;
  exam_date: string;
}

export interface ExamPaceInput {
  goal: 'learn' | 'exam';
  exam_level: number | null;
  exam_date: string | null;
  current_level: number;
  /** Fecha de hoy, AAAA-MM-DD. */
  today: string;
  base_new_per_day: number;
  masteries: LevelMastery[];
}

function dayNumber(date: string): number {
  const [year, month, day] = date.slice(0, 10).split('-').map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

/**
 * Con un examen del nivel actual o de uno superior y fecha futura, las palabras
 * nuevas al día que hacen falta para introducir lo que queda hasta ese nivel
 * antes de la semana de repaso. Si el ajuste del usuario basta, no acelera
 * (accelerated: false) y Hoy dice que da tiempo. null sin examen con fecha o
 * con un examen de un nivel ya superado.
 */
export function examPace(input: ExamPaceInput): ExamPace | null {
  const { exam_level: examLevel, exam_date: examDate } = input;
  if (input.goal !== 'exam' || examLevel == null || !examDate) return null;
  if (examLevel < input.current_level) return null;

  const daysToExam = dayNumber(examDate) - dayNumber(input.today);
  if (!Number.isFinite(daysToExam) || daysToExam <= 0) return null;

  const remaining = input.masteries
    .filter((mastery) => mastery.level >= input.current_level && mastery.level <= examLevel)
    .reduce((sum, mastery) => sum + Math.max(0, mastery.total_words - mastery.introduced_words), 0);
  const daysLeft = Math.max(1, daysToExam - EXAM_REVIEW_BUFFER_DAYS);
  const needed = Math.ceil(remaining / daysLeft);
  const base = Math.max(0, input.base_new_per_day);

  return {
    new_per_day: Math.min(EXAM_PACE_MAX_NEW_PER_DAY, Math.max(base, needed)),
    base_new_per_day: base,
    accelerated: needed > base,
    reachable: needed <= EXAM_PACE_MAX_NEW_PER_DAY,
    remaining_words: remaining,
    days_left: daysLeft,
    exam_level: examLevel,
    exam_date: examDate,
  };
}

export interface LevelExamReadiness {
  exam_level: number;
  settled_words: number;
  total_words: number;
  seen_grammar: number;
  total_grammar: number;
  /** Palabras asentadas sobre las totales de los niveles 1..exam_level, en %. */
  percent: number;
}

/**
 * Preparación para el examen de un nivel. El sílabo es acumulativo: el examen
 * de HSK 3 da por sabidas las palabras de HSK 1 y 2. Sin los recuentos de
 * algún nivel, null: no se inventa una cifra.
 */
export function levelExamReadiness(masteries: LevelMastery[], examLevel: number): LevelExamReadiness | null {
  const totals = { settled_words: 0, total_words: 0, seen_grammar: 0, total_grammar: 0 };
  for (let level = 1; level <= examLevel; level += 1) {
    const mastery = masteries.find((entry) => entry.level === level);
    if (!mastery) return null;
    totals.settled_words += mastery.settled_words;
    totals.total_words += mastery.total_words;
    totals.seen_grammar += mastery.seen_grammar;
    totals.total_grammar += mastery.total_grammar;
  }
  return {
    exam_level: examLevel,
    ...totals,
    percent: totals.total_words > 0 ? Math.floor((totals.settled_words / totals.total_words) * 100) : 0,
  };
}

export interface DiagnosticLevelAnswer {
  level: number;
  known: boolean;
}

function passedLevels(answers: DiagnosticLevelAnswer[], levels: readonly number[]): number {
  let passed = 0;
  for (const level of levels) {
    const ofLevel = answers.filter((answer) => answer.level === level);
    if (ofLevel.length < DIAGNOSTIC_WORDS_PER_LEVEL) break;
    if (ofLevel.filter((answer) => answer.known).length < DIAGNOSTIC_PASS) break;
    passed += 1;
  }
  return passed;
}

/**
 * Nivel en el que empieza quien hace el diagnóstico: el siguiente al último
 * superado seguido, sin pasar del último nivel ofrecido. Sin respuestas, el
 * primero.
 */
export function placeFromDiagnostic(answers: DiagnosticLevelAnswer[], levels: readonly number[]): number {
  if (levels.length === 0) return 1;
  const passed = passedLevels(answers, levels);
  return levels[Math.min(passed, levels.length - 1)];
}

/**
 * Nivel del que preguntar ahora, o null si el diagnóstico ha terminado: el
 * diagnóstico es adaptativo y no enseña HSK 3 a quien no supera HSK 1. Un
 * nivel termina en cuanto ya no se puede superar (más «no» de los que deja el
 * aprobado): seguir preguntando no cambia la ubicación.
 */
export function nextDiagnosticLevel(answers: DiagnosticLevelAnswer[], levels: readonly number[]): number | null {
  const allowedMisses = DIAGNOSTIC_WORDS_PER_LEVEL - DIAGNOSTIC_PASS;
  for (const level of levels) {
    const ofLevel = answers.filter((answer) => answer.level === level);
    const misses = ofLevel.filter((answer) => !answer.known).length;
    if (misses > allowedMisses) return null;
    if (ofLevel.length < DIAGNOSTIC_WORDS_PER_LEVEL) return level;
  }
  return null;
}

/**
 * Posiciones, en la lista del nivel ordenada por frecuencia, de las palabras
 * del diagnóstico: el centro de cada tramo, para no preguntar sólo las más
 * frecuentes, que casi todo el mundo reconoce.
 */
export function diagnosticPositions(total: number, count: number): number[] {
  if (total <= 0 || count <= 0) return [];
  if (total <= count) return Array.from({ length: total }, (_, index) => index);
  return Array.from({ length: count }, (_, index) => Math.floor(((index + 0.5) * total) / count));
}

/**
 * El contenido del nivel actual; si no hay, el del nivel más alto por debajo.
 * Nunca de un nivel superior.
 */
export function preferLevel<T extends { hsk_level: number }>(items: T[], level: number): T[] {
  const below = items.filter((item) => item.hsk_level <= level);
  if (below.length === 0) return [];
  const best = Math.max(...below.map((item) => item.hsk_level));
  return below.filter((item) => item.hsk_level === best);
}
