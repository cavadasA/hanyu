import type { HanyuClient } from '../client';
import { buildDailyPlan, type LearnerModel, type LevelMastery, type LevelProgress } from '@hanyu/domain';
import type { HskLevel } from '../types';
import { getLevelMastery, paceFor, promoteIfReady } from './level';
import { getReadingPlannerInput } from './readings';
import { EXERCISE_SESSION_LENGTH } from './exercises';
import { getSettings } from './settings';
import { callRpcVariants, createRepositoryError, getRequiredUserId, toDateString } from './shared';

/** Ejercicios al día que cuentan como bloque completado en Hoy: una sesión. */
const EXERCISES_TARGET = EXERCISE_SESSION_LENGTH;

// El planificador necesita el catálogo entero para puntuarlo, pero la respuesta
// de Today solo publica la ficha de la siguiente lectura. Se proyecta a las
// mismas columnas de antes para no arrastrar sus frases y preguntas completas
// en cada carga de la pantalla de inicio.
const NEXT_READING_FIELDS = [
  'slug',
  'title',
  'hsk_level',
  'format',
  'topic',
  'series',
  'series_index',
  'audio_kind',
] as const;

function toNextReading(row: Record<string, unknown> | null | undefined) {
  if (!row) return null;

  const next: Record<string, unknown> = {};
  for (const field of NEXT_READING_FIELDS) {
    if (row[field] !== undefined) {
      next[field] = row[field];
    }
  }
  return next;
}

function defaultTodayStats() {
  return {
    cards_reviewed: 0,
    cards_new: 0,
    exercises_done: 0,
    readings_done: 0,
    time_spent_ms: 0,
  };
}

function countFromRpc(payload: unknown) {
  const row = (Array.isArray(payload) ? payload[0] : payload) as any;
  return Number(row?.count || 0);
}

function isMissingRpcError(error: unknown) {
  return Boolean(
    error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: unknown }).code === 'PGRST202',
  );
}

async function optionalRpc(
  client: HanyuClient,
  rpcName: string,
  args: Record<string, unknown>,
) {
  try {
    return await callRpcVariants(client, rpcName, [args]);
  } catch (error) {
    if (isMissingRpcError(error)) {
      return null;
    }
    throw error;
  }
}

async function loadLearnQueue(client: HanyuClient, newPerDay: number | null) {
  const modeQueue = await optionalRpc(client, 'build_review_queue_mode', {
    p_mode: 'learn',
    p_deck_id: null,
    p_skill: 'recognition',
    p_limit: null,
    // Ritmo de examen (Plan 16): sólo cuando acelera; si no, el ajuste.
    ...(newPerDay !== null ? { p_new_per_day: newPerDay } : {}),
  });

  if (modeQueue !== null) {
    return modeQueue;
  }

  return optionalRpc(client, 'build_review_queue', {
    p_deck_id: null,
    p_skill: 'recognition',
    p_limit: null,
  });
}

/**
 * Unidades del nivel actual asentadas y totales, para saber si el nivel está
 * casi completo (Plan 15). level_unit_progress() cuenta también las unidades
 * bloqueadas por un prerrequisito, que study_units() omite. Si algo falla,
 * null: Hoy no ofrece la prueba de nivel.
 */
async function loadLevelProgress(client: HanyuClient, level: number): Promise<LevelProgress | null> {
  try {
    const { data, error } = await (client.rpc as any)('level_unit_progress', { p_level: level });
    const row = Array.isArray(data) ? data[0] : data;
    if (error || !row) return null;
    const total = Number(row.total_units);
    const settled = Number(row.settled_units);
    if (!Number.isFinite(total) || !Number.isFinite(settled)) return null;
    return { settled_units: settled, total_units: total };
  } catch {
    return null;
  }
}

/** Recuentos por nivel para la subida y el ritmo. Si fallan, null: Hoy carga igual. */
async function loadMasteries(client: HanyuClient, levels: number[]): Promise<LevelMastery[] | null> {
  try {
    return await getLevelMastery(levels, client);
  } catch {
    return null;
  }
}

export async function getToday(client: HanyuClient) {
  const [userId, settings] = await Promise.all([getRequiredUserId(client), getSettings(client)]);
  const today = toDateString();
  const goal = settings.goal === 'exam' ? 'exam' : 'learn';
  let currentLevel = Number(settings.current_level ?? 1);

  // Plan 16: antes de planificar, la subida de nivel. Se pide del nivel actual
  // al del examen (para el ritmo), y al menos el siguiente (para saber si
  // tiene contenido).
  const examLevel = goal === 'exam' ? Number(settings.exam_level ?? 0) : 0;
  const levels: number[] = [];
  for (let level = currentLevel; level <= Math.max(currentLevel + 1, examLevel); level += 1) levels.push(level);
  const masteries = await loadMasteries(client, levels);
  let promoted = false;
  if (masteries) {
    const promotion = await promoteIfReady(currentLevel, masteries, client);
    promoted = promotion.promoted;
    currentLevel = promotion.current_level;
  }
  const levelUp = promoted || settings.level_up_pending
    ? { from: currentLevel - 1, to: currentLevel }
    : null;
  const pace = masteries ? paceFor(settings, currentLevel, masteries) : null;
  const newPerDay = pace && pace.new_per_day > pace.base_new_per_day ? pace.new_per_day : null;

  const [deckSizeRpc, dueRpc, dueStateRpc, statsResult, readingInput, unitData, queueData] = await Promise.all([
    callRpcVariants(client, 'count_deck_cards', [{ p_deck_id: null, p_due_only: false }]),
    callRpcVariants(client, 'count_deck_cards', [{ p_deck_id: null, p_due_only: true }]),
    optionalRpc(client, 'count_due_cards_by_state', { p_deck_id: null, p_skill: 'recognition' }),
    client.from('user_stats').select('*').eq('user_id', userId).eq('date', today).maybeSingle(),
    getReadingPlannerInput(currentLevel as HskLevel, userId, client),
    optionalRpc(client, 'active_unit', {}),
    loadLearnQueue(client, newPerDay),
  ]);
  // Con objetivo de examen el simulacro ya está en el plan: no hace falta medir.
  const levelProgress = goal === 'exam' ? null : await loadLevelProgress(client, currentLevel);

  if (statsResult.error) {
    throw createRepositoryError(statsResult.error, 'No se pudieron cargar las estadísticas del día');
  }

  const todayStats = {
    ...defaultTodayStats(),
    ...(statsResult.data || {}),
  };

  const blocks = [
    Number((todayStats as any).cards_reviewed || 0) > 0,
    Number((todayStats as any).exercises_done || 0) >= EXERCISES_TARGET,
    Number((todayStats as any).readings_done || 0) >= 1,
  ];

  const unitRow = Array.isArray(unitData) ? unitData[0] : unitData;
  const unitTitleEs = unitRow ? await spanishUnitTitle(client, unitRow.hsk_level, unitRow.code) : null;
  const dueStateRow = (Array.isArray(dueStateRpc) ? dueStateRpc[0] : dueStateRpc) as {
    regular_due_count?: number;
    relearning_count?: number;
  } | null;
  const queue = (queueData ?? []) as Array<{ is_new: boolean; fsrs_state: string; word_id?: number }>;

  // Lo que se está aprendiendo ahora sale de la cola de aprendizaje, que ya
  // está cargada: son las tarjetas que el usuario tiene abiertas hoy. La unidad
  // activa daría el temario, no lo que de verdad está en juego esta sesión.
  const learner: LearnerModel = {
    target_word_ids: [...new Set(
      queue.map(row => Number(row.word_id)).filter(id => Number.isFinite(id)),
    )],
    known_word_ids: readingInput.known_word_ids,
    learning_word_ids: readingInput.learning_word_ids,
    recent_content_ids: readingInput.recent_content_ids,
    covered_topics: readingInput.covered_topics,
  };

  const plan = buildDailyPlan({
    due_reviews: dueStateRow ? Number(dueStateRow.regular_due_count ?? 0) : countFromRpc(dueRpc),
    relearning: dueStateRow ? Number(dueStateRow.relearning_count ?? 0) : 0,
    review_completed: Number((todayStats as any).cards_reviewed || 0),
    review_target: Number(settings.review_limit_per_day ?? 200),
    active_unit: unitRow
      ? {
          code: String(unitRow.code),
          title: String(unitRow.title),
          title_es: unitTitleEs,
          total_words: Number(unitRow.total_words),
          settled_words: Number(unitRow.settled_words),
          hsk_level: Number(unitRow.hsk_level),
          word_count: Number(unitRow.word_count ?? unitRow.total_words),
          pattern_count: Number(unitRow.pattern_count ?? 0),
          grammar_id: unitRow.grammar_id == null ? undefined : Number(unitRow.grammar_id),
          total_items: Number(unitRow.total_items ?? unitRow.total_words),
          settled_items: Number(unitRow.settled_items ?? unitRow.settled_words),
        }
      : null,
    new_allowance: queue.filter((row) => row.is_new).length,
    deck_size: countFromRpc(deckSizeRpc),
    new_quota_left: Math.max(
      0,
      Number(settings.new_cards_per_day ?? 10) - Number((todayStats as any).cards_new || 0),
    ),
    readings: readingInput.rankable,
    // Hay catálogo pero no se ha podido puntuar: el paso lo dice en vez de
    // afirmar que no hay lecturas.
    readings_unavailable: readingInput.rows.length > 0 && readingInput.rankable.length === 0,
    finished_reading_ids: readingInput.finished_slugs,
    // El banco de ejercicios todavía no se rankea, pero la unidad activa tiene su
    // sesión de ejercicios en Practice: el paso lleva allí con la meta del día.
    exercises: [],
    unit_exercises: {
      completed: Number((todayStats as any).exercises_done || 0),
      target: EXERCISES_TARGET,
    },
    exam_date: (settings as { exam_date?: string | null }).exam_date ?? null,
    goal,
    exam_level: settings.exam_level ?? null,
    current_level: currentLevel,
    level_progress: levelProgress,
    pace,
    learner,
  });

  const chosen = plan.steps.find(step => step.kind === 'reading' && step.status === 'ready');
  const chosenSlug = chosen ? String((chosen.payload as { id?: unknown })?.id ?? '') : '';
  // La tarjeta de hoy enseña la lectura que el plan eligió. Cuando el plan no
  // tiene ninguna, la primera sin terminar; una lectura ya leída no vuelve a
  // ofrecerse como "la siguiente".
  const nextReading =
    readingInput.rows.find(row => String(row.slug) === chosenSlug) ??
    readingInput.rows.find(row => !readingInput.finished_slugs.includes(String(row.slug))) ??
    null;

  return {
    profile: {
      current_level: currentLevel,
    },
    /** Plan 16: subida de nivel que Hoy aún no ha enseñado. */
    level_up: levelUp,
    flashcards: {
      deck_size: countFromRpc(deckSizeRpc),
      due: countFromRpc(dueRpc),
      new_target: Number(settings.new_cards_per_day ?? 10),
      review_target: Number(settings.review_limit_per_day ?? 200),
      completed: Number((todayStats as any).cards_reviewed || 0),
    },
    exercises: {
      target: EXERCISES_TARGET,
      completed: Number((todayStats as any).exercises_done || 0),
    },
    reading: {
      target: 1,
      completed: Number((todayStats as any).readings_done || 0),
      level: currentLevel,
      next: toNextReading(nextReading),
    },
    progress: {
      completed_blocks: blocks.filter(Boolean).length,
      total_blocks: 3,
    },
    steps: plan.steps,
  };
}

/**
 * Título en español de una unidad (P5). active_unit sólo devuelve el chino; se
 * busca en unit por (nivel, código). Sin él (base sin migrar, sin red), null:
 * la app enseña sólo el chino.
 */
export async function spanishUnitTitle(client: HanyuClient, level: unknown, code: unknown): Promise<string | null> {
  if (code === null || code === undefined) return null;
  try {
    let query: any = (client.from as any)('unit').select('title_es').eq('code', String(code));
    if (level !== null && level !== undefined) query = query.eq('hsk_level', Number(level));
    const { data, error } = await query.maybeSingle();
    if (error || !data?.title_es) return null;
    return String(data.title_es);
  } catch {
    return null;
  }
}
