import type { HanyuClient } from '../client';
import { cardPhase, emptyState, reviewForecast, schedulingParams } from '@hanyu/domain';
import type {
  RevertReviewResult,
  RevertOutcome,
  ReviewEvent,
  ReviewSyncResult,
  SchedulingPhase,
  SchedulingState,
  VersionedCard,
  LearningSkill,
  WordContext,
  BuildQueueInput,
} from '../types';
import { getSettings } from './settings';
import {
  callRpcVariants,
  createRepositoryError,
  getRequiredUserId,
} from './shared';
import { resolveNewPerDay } from './level';

const WORD_SELECT =
  'id, hanzi, traditional, pinyin, meaning_en, meaning_es, classifier, hsk_level, pos, frequency, sense_index, variants';

function countFromRpc(payload: unknown) {
  const row = (Array.isArray(payload) ? payload[0] : payload) as any;
  return Number(row?.count ?? 0);
}

function mapVersionedCardRow(row: any, word?: any): VersionedCard {
  if (row.version === undefined || row.version === null) {
    throw createRepositoryError(new Error('Card version is missing'), 'No se pudo cargar la tarjeta');
  }

  const relatedWord = word ?? (Array.isArray(row.words) ? row.words[0] : row.words);

  return {
    id: String(row.card_id ?? row.id),
    user_id: String(row.user_id ?? ''),
    word_id: Number(row.word_id),
    skill: (row.skill ?? 'recognition') as VersionedCard['skill'],
    scheduling: {
      difficulty: Number(row.difficulty ?? 0),
      stability: Number(row.stability ?? 0),
      reps: Number(row.reps ?? 0),
      lapses: Number(row.lapses ?? 0),
      learning_steps: Number(row.learning_steps ?? 0),
      scheduled_days: Number(row.scheduled_days ?? 0),
      elapsed_days: Number(row.elapsed_days ?? 0),
      state: (row.fsrs_state ?? 'new') as SchedulingPhase,
      due: String(row.next_review_at ?? new Date().toISOString()),
      last_review: row.last_reviewed_at ? String(row.last_reviewed_at) : null,
    } satisfies SchedulingState,
    is_new: Boolean(row.is_new),
    version: Number(row.version),
    hanzi: relatedWord?.hanzi,
    pinyin: relatedWord?.pinyin,
    traditional: relatedWord?.traditional ?? null,
    meaning_en: relatedWord?.meaning_en,
    meaning_es: relatedWord?.meaning_es ?? null,
    classifier: relatedWord?.classifier ?? null,
    hsk_level: relatedWord?.hsk_level,
    pos: relatedWord?.pos ?? null,
    frequency: relatedWord?.frequency ?? null,
    sense_index: relatedWord?.sense_index ?? null,
    variants: relatedWord?.variants ?? [],
    context: row.context ?? null,
  };
}

type ReviewSyncOutcome = ReviewSyncResult['outcome'];

function normalizeReviewSyncOutcome(data: unknown): ReviewSyncOutcome {
  const row = Array.isArray(data) ? data[0] : data;

  if (!row || typeof row !== 'object') {
    throw createRepositoryError(
      new Error('No se pudo sincronizar el repaso'),
      'No se pudo sincronizar el repaso'
    );
  }

  const outcome = (row as { outcome?: unknown }).outcome;
  if (outcome !== 'applied' && outcome !== 'duplicate' && outcome !== 'conflict') {
    throw createRepositoryError(
      new Error('No se pudo sincronizar el repaso'),
      'No se pudo sincronizar el repaso'
    );
  }

  return outcome;
}

/**
 * La cola llega ya decidida: qué entra hoy y cuánto son reglas sobre el
 * conjunto completo de tarjetas, y solo se pueden aplicar donde está ese
 * conjunto. Este repositorio no recorta ni reordena; el orden fino lo pone
 * `orderQueue` del paquete de dominio, que necesita la curva de olvido.
 */
export async function buildQueue(
  input: BuildQueueInput,
  client: HanyuClient,
): Promise<{ cards: VersionedCard[]; deck_size: number | null }> {
  // writing es de carácter y tiene su propia cola (build_writing_queue).
  const validSkills = ['recognition', 'recall', 'listening', 'reading', 'production', 'pronunciation'];
  const validModes = ['learn', 'review', 'exam', 'practice'];
  const queueArgs = {
    p_deck_id: typeof input.deckId === 'string' ? input.deckId : null,
    p_skill: (typeof input.skill === 'string' && validSkills.includes(input.skill)
      ? input.skill
      : 'recognition') as LearningSkill,
    p_limit: typeof input.limit === 'number' ? input.limit : null,
    p_mode: typeof input.mode === 'string' && validModes.includes(input.mode)
      ? input.mode
      : 'review',
  };
  // «Aprender N más»: la sesión da N y el tope del día sube al máximo que
  // admite el servidor (100), así que sólo corta quien ya ha metido 100 hoy.
  const extraNew = queueArgs.p_mode === 'learn' && typeof input.extraNew === 'number' && input.extraNew > 0
    ? Math.min(Math.floor(input.extraNew), 100)
    : null;
  if (extraNew !== null) queueArgs.p_limit = extraNew;
  // Ritmo de examen (Plan 16): sólo en Learn de reconocimiento, que es la cola
  // de palabras nuevas; si no acelera, el ajuste del usuario.
  const newPerDay = extraNew !== null
    ? 100
    : queueArgs.p_mode === 'learn' && queueArgs.p_skill === 'recognition'
      ? await resolveNewPerDay(client)
      : null;
  const { data, error } = await client.rpc(
    'build_review_queue_mode',
    newPerDay !== null ? { ...queueArgs, p_new_per_day: newPerDay } : queueArgs,
  );

  if (error) {
    throw createRepositoryError(error, 'No se pudo preparar la cola de estudio');
  }

  let deckSize: number | null = null;
  if (input.deckId) {
    try {
      const count = await callRpcVariants(client, 'count_deck_cards', [
        { p_deck_id: input.deckId, p_due_only: false },
      ]);
      deckSize = countFromRpc(count);
    } catch {
      // La cola sigue siendo útil si una instalación aún no expone el contador.
    }
  }

  const rows = (data ?? []) as any[];
  if (rows.length === 0) {
    return { cards: [], deck_size: deckSize };
  }

  const { data: words, error: wordsError } = await client
    .from('words')
    .select(WORD_SELECT)
    .in('id', rows.map((row) => Number(row.word_id)));

  if (wordsError) {
    throw createRepositoryError(wordsError, 'No se pudieron cargar las palabras de la cola');
  }

  const byId = new Map((words ?? []).map((word: any) => [Number(word.id), word]));

  return {
    cards: rows.map((row) => ({
      ...mapVersionedCardRow(row, byId.get(Number(row.word_id))),
      is_new: Boolean(row.is_new),
    })),
    deck_size: deckSize,
  };
}

export async function getCard(
  id: string,
  client: HanyuClient,
  skill: LearningSkill = 'recognition',
): Promise<VersionedCard> {
  const userId = await getRequiredUserId(client);

  const { data, error } = await client
    .from('srs_cards')
    .select(
      `id, user_id, word_id, version, words:word_id(${WORD_SELECT})`,
    )
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw createRepositoryError(error, 'No se pudo cargar la tarjeta');
  }

  if (!data) {
    // El message se queda en inglés: el sincronizador lo reconoce («not found»).
    const notFound = new Error('Card not found') as Error & { status?: number; userMessage?: string };
    notFound.status = 404;
    notFound.userMessage = 'No se encontró la tarjeta';
    throw notFound;
  }

  const { data: state, error: stateError } = await client
    .from('learner_skill_state')
    .select(
      'skill, difficulty, stability, reps, lapses, learning_steps, scheduled_days, elapsed_days, fsrs_state, next_review_at, last_reviewed_at, version',
    )
    .eq('user_id', userId)
    .eq('target_kind', 'word')
    .eq('target_id', data.word_id)
    .eq('skill', skill)
    .maybeSingle();

  if (stateError) {
    throw createRepositoryError(stateError, 'No se pudo cargar la programación de la tarjeta');
  }

  const fallback = emptyState(new Date());
  const cardRow = data as any;
  const stateRow = (state as any) ?? {
    skill,
    difficulty: fallback.difficulty,
    stability: fallback.stability,
    reps: fallback.reps,
    lapses: fallback.lapses,
    learning_steps: fallback.learning_steps,
    scheduled_days: fallback.scheduled_days,
    elapsed_days: fallback.elapsed_days,
    fsrs_state: fallback.state,
    next_review_at: fallback.due,
    last_reviewed_at: fallback.last_review,
  };
  return mapVersionedCardRow(
    {
      ...cardRow,
      ...stateRow,
    },
  );
}

export async function reviewCardEvent(event: ReviewEvent, client: HanyuClient): Promise<ReviewSyncResult> {
  const { data, error } = await (client.rpc as any)('apply_review', {
    p_card_id: event.card_id,
    p_review_id: event.review_id,
    p_reviewed_at: event.reviewed_at,
    p_expected_version: event.expected_version,
    p_grade: event.grade,
    p_skill: event.skill,
    p_state: event.state,
    p_prior: event.prior,
    p_time_ms: event.time_ms,
  });

  if (error) {
    throw createRepositoryError(error, 'No se pudo sincronizar el repaso');
  }

  const outcome = normalizeReviewSyncOutcome(data);
  const card = await getCard(event.card_id, client, event.skill);

  return { outcome, card };
}

/**
 * Revierte en servidor una valoración ya sincronizada.
 *
 * Devuelve el resultado en vez de lanzar cuando la reversión no se aplica:
 * 'conflict' y 'already_reverted' son respuestas legítimas del servidor que la
 * interfaz tiene que poder explicar, no fallos.
 */
export async function revertReview(
  reviewId: string,
  client: HanyuClient,
): Promise<RevertReviewResult> {
  const { data, error } = await (client.rpc as any)('revert_review', {
    p_review_id: reviewId,
  });

  if (error) {
    throw createRepositoryError(error, 'No se pudo deshacer el repaso');
  }

  const row = Array.isArray(data) ? data[0] : data;
  const outcome = String((row as any)?.outcome ?? 'not_found') as RevertOutcome;
  if (outcome === 'not_found') {
    return { outcome, card: null };
  }

  const cardId = (row as any)?.card_id;
  if (typeof cardId !== 'string' || cardId.length === 0) {
    throw createRepositoryError(new Error('Revert response is missing card_id'), 'No se pudo deshacer el repaso');
  }

  const card = await getCard(cardId, client);

  return { outcome, card };
}

export async function addCard(
  wordId: number | string,
  client: HanyuClient,
  options: { deckId?: string; context?: WordContext } = {},
) {
  const userId = await getRequiredUserId(client);
  const numericWordId = Number(wordId);

  // Ensure the shared SRS card (idempotent; never reset an existing one).
  const { error: cardError } = await client
    .from('srs_cards')
    .upsert(
      { user_id: userId, word_id: numericWordId } as any,
      { onConflict: 'user_id,word_id', ignoreDuplicates: true }
    );
  if (cardError) throw createRepositoryError(cardError, 'No se pudo añadir la tarjeta');

  if (options.context) {
    const { error: contextError } = await client
      .from('word_context')
      .upsert(
        {
          user_id: userId,
          word_id: numericWordId,
          sentence: options.context.sentence,
          source_kind: options.context.source_kind,
          source_id: options.context.source_id,
        } as any,
        { onConflict: 'user_id,word_id,sentence', ignoreDuplicates: true },
      );
    if (contextError) throw createRepositoryError(contextError, 'No se pudo guardar el contexto de la palabra');
  }

  // Resolve target deck (explicit, else the default deck).
  let targetDeckId = options.deckId;
  if (!targetDeckId) {
    const { data: def } = await client
      .from('decks')
      .select('id')
      .eq('user_id', userId)
      .eq('is_default', true)
      .maybeSingle();
    targetDeckId = (def as any)?.id;
  }
  if (targetDeckId) {
    const { error: memberError } = await client
      .from('deck_cards')
      .upsert({ deck_id: targetDeckId, word_id: numericWordId } as any, {
        onConflict: 'deck_id,word_id',
      });
    if (memberError) throw createRepositoryError(memberError, 'No se pudo añadir la palabra al mazo');
  }

  return { word_id: numericWordId, deck_id: targetDeckId ?? null };
}

export async function createStudyPlan(levels: number[], client: HanyuClient) {
  const { data, error } = await (client.rpc as any)('create_study_plan', { p_levels: levels });

  if (error) {
    throw createRepositoryError(error, 'No se pudo crear el plan de estudio');
  }

  const row = Array.isArray(data) ? data[0] : data;
  return { deck_id: String(row?.deck_id ?? ''), scope_size: Number(row?.scope_size ?? 0) };
}

export async function submitDiagnostic(
  results: Array<{ word_id: number; known: boolean }>,
  client: HanyuClient,
) {
  const { data, error } = await (client.rpc as any)('submit_diagnostic', { p_results: results });

  if (error) {
    throw createRepositoryError(error, 'No se pudo guardar el diagnóstico');
  }

  const row = Array.isArray(data) ? data[0] : data;
  return { suspended: Number(row?.suspended ?? 0), queued: Number(row?.queued ?? 0) };
}

/**
 * Quien empieza en un nivel superior sabe los de abajo: sus palabras se dan por
 * sabidas (suspendidas, sin tarjeta) si aún no están en estudio. Devuelve
 * cuántas se marcaron.
 */
export async function markLowerLevelsKnown(level: number, client: HanyuClient): Promise<number> {
  const { data, error } = await (client.rpc as any)('mark_lower_levels_known', { p_level: level });

  if (error) {
    throw createRepositoryError(error, 'No se pudo guardar tu nivel de partida');
  }

  return Number(data ?? 0);
}

export async function getFlashcardStats(client: HanyuClient) {
  const userId = await getRequiredUserId(client);
  const now = new Date();
  const nowIso = now.toISOString();
  const params = schedulingParams({ request_retention: (await getSettings(client)).request_retention });

  const [totalResult, dueResult, statusResult, levelResult] = await Promise.all([
    client.from('srs_cards').select('*', { count: 'exact', head: true }).eq('user_id', userId),
    client
      .from('learner_skill_state')
      .select('fsrs_state, next_review_at', { count: 'exact' })
      .eq('user_id', userId)
      .eq('target_kind', 'word')
      .eq('skill', 'recognition')
      .eq('suspended', false),
    client
      .from('learner_skill_state')
      .select('fsrs_state, difficulty, stability, reps, lapses, learning_steps, scheduled_days, elapsed_days, next_review_at, last_reviewed_at')
      .eq('user_id', userId)
      .eq('target_kind', 'word')
      .eq('skill', 'recognition')
      // Lo suspendido (lo que el diagnóstico da por sabido, aunque no tenga
      // tarjeta) no es una tarjeta nueva ni en estudio.
      .eq('suspended', false),
    client
      .from('srs_cards')
      .select('word_id, words:word_id(hsk_level)')
      .eq('user_id', userId),
  ]);

  if (totalResult.error) {
    throw createRepositoryError(totalResult.error, 'No se pudieron contar las tarjetas');
  }

  if (dueResult.error) {
    throw createRepositoryError(dueResult.error, 'No se pudo contar lo pendiente');
  }

  if (statusResult.error) {
    throw createRepositoryError(statusResult.error, 'No se pudo cargar el estado de las tarjetas');
  }

  if (levelResult.error) {
    throw createRepositoryError(levelResult.error, 'No se pudo cargar el resumen por nivel');
  }

  const byStatus: Record<string, number> = {};
  for (const row of (statusResult.data || []) as any[]) {
    const phase = cardPhase({
      difficulty: Number(row.difficulty ?? 0),
      stability: Number(row.stability ?? 0),
      reps: Number(row.reps ?? 0),
      lapses: Number(row.lapses ?? 0),
      learning_steps: Number(row.learning_steps ?? 0),
      scheduled_days: Number(row.scheduled_days ?? 0),
      elapsed_days: Number(row.elapsed_days ?? 0),
      state: row.fsrs_state ?? 'new',
      due: String(row.next_review_at ?? nowIso),
      last_review: row.last_reviewed_at ? String(row.last_reviewed_at) : null,
    }, now, params);
    byStatus[phase] = (byStatus[phase] || 0) + 1;
  }

  const byLevel: Record<string, number> = {};
  for (const row of (levelResult.data || []) as any[]) {
    const relation = Array.isArray(row.words) ? row.words[0] : row.words;
    const level = relation?.hsk_level;
    if (level !== undefined && level !== null) {
      byLevel[level] = (byLevel[level] || 0) + 1;
    }
  }

  const scheduled = ((dueResult.data || []) as any[]).filter(
    (row) => row.fsrs_state !== 'new' && row.next_review_at !== null,
  );
  return {
    total: totalResult.count || 0,
    due: scheduled.filter((row) => row.next_review_at <= nowIso).length,
    by_status: byStatus,
    by_level: byLevel,
    forecast: reviewForecast(
      scheduled.map((row) => String(row.next_review_at)),
      now,
    ),
  };
}
