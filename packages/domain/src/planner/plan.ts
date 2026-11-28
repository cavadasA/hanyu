//
// El orden de decisión de la auditoría, con los pasos que todavía no tienen
// material devolviendo `unavailable` y su motivo. Declarar el hueco es
// información; taparlo con contenido de relleno sería una mentira, y omitir el
// paso escondería que falta trabajo por hacer.
import { rankContent, type LearnerModel, type RankableContent, type RankReason } from './rank';
import type { ExamPace } from './level';

// El camino por niveles (Plan 16) se publica desde aquí: index.ts ya exporta este módulo.
export * from './level';

export type PlanStepKind =
  | 'reviews'
  | 'relearning'
  | 'new_items'
  | 'reading'
  | 'exercises'
  | 'exam';

export type PlanStepReason =
  | 'nothing_due'
  | 'no_content'
  | 'no_suitable_content'
  // Hay catálogo, pero no se ha podido resolver su vocabulario. Rankear sin él
  // ordenaría por desempate alfabético fingiendo una decisión que no se tomó.
  | 'content_unavailable'
  | 'no_exam_date'
  | 'daily_limit_reached'
  // La cola de aprendizaje sale de los mazos activos: sin mazo no hay palabras
  // nuevas que ofrecer, y decir que el cupo está agotado sería falso.
  | 'no_deck'
  // Queda cupo hoy, pero los mazos activos no tienen palabras nuevas que dar.
  | 'no_new_words'
  | 'unit_unavailable';

export interface PlanStep {
  kind: PlanStepKind;
  status: 'ready' | 'unavailable';
  reason?: PlanStepReason;
  why?: RankReason[];
  payload?: Record<string, unknown>;
}

export interface DailyPlanInput {
  due_reviews: number;
  relearning: number;
  review_completed?: number;
  review_target?: number;
  active_unit: {
    code: string;
    title: string;
    /** Traducción del título del sílabo (P5). */
    title_es?: string | null;
    total_words: number;
    settled_words: number;
    hsk_level?: number;
    word_count?: number;
    pattern_count?: number;
    grammar_id?: number;
    total_items?: number;
    settled_items?: number;
  } | null;
  new_allowance: number;
  /** Tarjetas en los mazos activos. 0 = el usuario aún no ha añadido ningún mazo. */
  deck_size?: number;
  /** Cupo diario de palabras nuevas que queda hoy (ajuste menos introducidas). */
  new_quota_left?: number;
  readings: RankableContent[];
  /** El catálogo existe pero no se ha podido puntuar. Ver `content_unavailable`. */
  readings_unavailable?: boolean;
  /** Lecturas ya terminadas: la lectura con ayuda no las repite. */
  finished_reading_ids?: string[];
  exercises: RankableContent[];
  /**
   * La sesión de ejercicios de la unidad activa (Practice → Exercises), con lo
   * hecho hoy. Existe aunque el banco todavía no se rankee: sin esto el paso
   * decía que no había ejercicios.
   */
  unit_exercises?: { completed: number; target: number };
  exam_date: string | null;
  /** Para qué estudia (Plan 15). Sin él, 'learn'. */
  goal?: 'learn' | 'exam';
  /** Nivel del examen que prepara, con goal = 'exam'. */
  exam_level?: number | null;
  /** Nivel actual del usuario. */
  current_level?: number;
  /** Unidades del nivel actual asentadas y totales. null si no se sabe. */
  level_progress?: LevelProgress | null;
  /**
   * Ritmo de examen (Plan 16). Con examen con fecha, el paso de palabras nuevas
   * lo lleva para que Hoy diga si acelera, si no da tiempo o si va bien.
   */
  pace?: ExamPace | null;
  learner?: LearnerModel;
}

export interface LevelProgress {
  settled_units: number;
  total_units: number;
}

/**
 * Parte del nivel actual, en unidades asentadas, a partir de la cual Hoy ofrece
 * el simulacro como prueba de nivel aunque el objetivo no sea un examen.
 */
export const LEVEL_NEARLY_COMPLETE_RATIO = 0.9;

export function isLevelNearlyComplete(progress: LevelProgress | null | undefined): boolean {
  if (!progress || progress.total_units <= 0) return false;
  return progress.settled_units / progress.total_units >= LEVEL_NEARLY_COMPLETE_RATIO;
}

const EMPTY_LEARNER: LearnerModel = {
  target_word_ids: [],
  known_word_ids: [],
  recent_content_ids: [],
  covered_topics: [],
};

function best(items: RankableContent[], learner: LearnerModel) {
  let winner: { item: RankableContent; value: number; reasons: RankReason[] } | null = null;

  for (const item of items) {
    const { value, reasons } = rankContent(item, learner);
    if (
      !winner ||
      value > winner.value ||
      (value === winner.value && item.id.localeCompare(winner.item.id) < 0)
    ) {
      winner = { item, value, reasons };
    }
  }

  return winner && winner.value > 0 ? winner : null;
}

/**
 * Sin lectura ideal, la más asequible de las que quedan por leer (P7 de la
 * auditoría UX): la de mayor proporción de palabras conocidas, en estudio u
 * objetivo. Con empate, la primera del catálogo, que viene ordenado por serie
 * e índice: así las series se empiezan por el principio. Se lee con el pinyin
 * activado.
 */
function closestWithHelp(items: RankableContent[], learner: LearnerModel, finished: string[]) {
  const familiar = new Set([
    ...learner.known_word_ids,
    ...learner.target_word_ids,
    ...(learner.learning_word_ids ?? []),
  ]);
  let winner: { item: RankableContent; ratio: number } | null = null;

  for (const item of items) {
    if (item.word_ids.length === 0) continue;
    if (finished.includes(item.id) || learner.recent_content_ids.includes(item.id)) continue;
    const ratio = item.word_ids.filter((id) => familiar.has(id)).length / item.word_ids.length;
    if (!winner || ratio > winner.ratio) {
      winner = { item, ratio };
    }
  }

  return winner;
}

export function buildDailyPlan(input: DailyPlanInput): { steps: PlanStep[] } {
  const learner = input.learner ?? EMPTY_LEARNER;
  const steps: PlanStep[] = [];

  steps.push(
    input.due_reviews > 0
      ? {
          kind: 'reviews',
          status: 'ready',
          payload: {
            count: input.due_reviews,
            completed: input.review_completed ?? 0,
            target: input.review_target ?? input.due_reviews,
          },
        }
      : { kind: 'reviews', status: 'unavailable', reason: 'nothing_due' },
  );

  steps.push(
    input.relearning > 0
      ? { kind: 'relearning', status: 'ready', payload: { count: input.relearning } }
      : { kind: 'relearning', status: 'unavailable', reason: 'nothing_due' },
  );

  const activeUnit = input.active_unit;
  const grammarPractice = activeUnit?.grammar_id != null && (
    activeUnit.word_count === 0 ||
    (activeUnit.pattern_count ?? 0) > 0 && activeUnit.settled_words >= activeUnit.total_words
  );
  if (grammarPractice) {
    steps.push({
      kind: 'new_items',
      status: 'ready',
      payload: {
        grammar_id: activeUnit.grammar_id,
        grammar_only: true,
        unit_code: activeUnit.code,
        unit_title: activeUnit.title,
        ...(activeUnit.title_es ? { unit_title_es: activeUnit.title_es } : {}),
        unit_level: activeUnit.hsk_level,
        unit_progress: `${activeUnit.settled_items ?? 0}/${activeUnit.total_items ?? 1}`,
      },
    });
  } else if (!activeUnit) {
    steps.push({ kind: 'new_items', status: 'unavailable', reason: 'unit_unavailable' });
  } else if (input.new_allowance <= 0) {
    const reason: PlanStepReason = input.deck_size === 0
      ? 'no_deck'
      : (input.new_quota_left ?? 0) > 0
        ? 'no_new_words'
        : 'daily_limit_reached';
    steps.push({ kind: 'new_items', status: 'unavailable', reason });
  } else {
    const settledItems = activeUnit.settled_items ?? activeUnit.settled_words;
    const totalItems = activeUnit.total_items ?? activeUnit.total_words;
    steps.push({
      kind: 'new_items',
      status: 'ready',
      payload: {
        count: input.new_allowance,
        unit_code: activeUnit.code,
        unit_title: activeUnit.title,
        ...(activeUnit.title_es ? { unit_title_es: activeUnit.title_es } : {}),
        ...(activeUnit.hsk_level != null ? { unit_level: activeUnit.hsk_level } : {}),
        unit_progress: `${settledItems}/${totalItems}`,
        ...(input.pace ? { pace: input.pace } : {}),
      },
    });
  }

  // La lectura sale del nivel actual (Plan 16): la ideal, o la más asequible
  // con ayuda. Sólo cuando no queda ninguna del nivel por leer se mira el
  // resto del catálogo (el nivel anterior).
  const finished = input.finished_reading_ids ?? [];
  const level = input.current_level;
  const ofLevel = (item: RankableContent) => level == null || item.hsk_level == null || item.hsk_level === level;
  const pools = [input.readings.filter(ofLevel), input.readings.filter((item) => !ofLevel(item))];
  let reading: ReturnType<typeof best> = null;
  let assisted: ReturnType<typeof closestWithHelp> = null;
  for (const pool of pools) {
    reading = best(pool, learner);
    assisted = reading ? null : closestWithHelp(pool, learner, finished);
    if (reading || assisted) break;
  }
  steps.push(
    reading
      ? { kind: 'reading', status: 'ready', why: reading.reasons, payload: { id: reading.item.id } }
      : assisted
        ? {
            kind: 'reading',
            status: 'ready',
            why: [{ kind: 'with_help', ratio: assisted.ratio }],
            payload: { id: assisted.item.id, assisted: true },
          }
        : {
            kind: 'reading',
            status: 'unavailable',
            reason: input.readings.length > 0
              ? 'no_suitable_content'
              : input.readings_unavailable
                ? 'content_unavailable'
                : 'no_content',
          },
  );

  const exercise = best(input.exercises, learner);
  steps.push(
    exercise
      ? { kind: 'exercises', status: 'ready', why: exercise.reasons, payload: { id: exercise.item.id } }
      : input.unit_exercises
        ? { kind: 'exercises', status: 'ready', payload: { ...input.unit_exercises } }
        : {
            kind: 'exercises',
            status: 'unavailable',
            reason: input.exercises.length > 0 ? 'no_suitable_content' : 'no_content',
          },
  );

  // El simulacro sólo aparece si se pidió (Plan 15): con objetivo de examen,
  // con su nivel y su fecha si la hay; o como prueba de nivel cuando el nivel
  // actual está casi completo. Quien sólo aprende no ve nada del examen.
  if (input.goal === 'exam') {
    steps.push({
      kind: 'exam',
      status: 'ready',
      payload: {
        exam_date: input.exam_date,
        level: input.exam_level ?? input.current_level ?? null,
        purpose: 'exam',
      },
    });
  } else if (isLevelNearlyComplete(input.level_progress)) {
    steps.push({
      kind: 'exam',
      status: 'ready',
      payload: { exam_date: null, level: input.current_level ?? null, purpose: 'level_check' },
    });
  }

  return { steps };
}
