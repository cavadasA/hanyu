// El camino por niveles (Plan 16) en la capa de datos: la base da los
// recuentos y ejecuta la subida; las reglas son de @hanyu/domain.
import {
  examPace,
  levelExamReadiness,
  levelUpStatus,
  nextLevelToPromote,
  type ExamPace,
  type LevelExamReadiness,
  type LevelMastery,
  type LevelUpStatus,
} from '@hanyu/domain';
import type { HanyuClient } from '../client';
import { getSettings, updateSettings } from './settings';
import { createRepositoryError, toDateString } from './shared';

export type { LevelMastery } from '@hanyu/domain';

export interface LevelOverview {
  current_level: number;
  mastery: LevelMastery;
  status: LevelUpStatus;
  /** El nivel siguiente si tiene contenido; null en el último. */
  next_level: number | null;
  /** Ya hay mazo de estudio activo del nivel siguiente. */
  next_deck_added: boolean;
  exam: (LevelExamReadiness & { exam_date: string | null }) | null;
  pace: ExamPace | null;
}

function rpc(client: HanyuClient, name: string, args: Record<string, unknown>) {
  return (client.rpc as any)(name, args) as Promise<{ data: unknown; error: unknown }>;
}

function rows(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) return data as Record<string, unknown>[];
  return data ? [data as Record<string, unknown>] : [];
}

function range(from: number, to: number): number[] {
  const levels: number[] = [];
  for (let level = from; level <= to; level += 1) levels.push(level);
  return levels;
}

function toMastery(row: Record<string, unknown>): LevelMastery {
  const number = (value: unknown) => {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : 0;
  };
  return {
    level: number(row.level),
    total_words: number(row.total_words),
    settled_words: number(row.settled_words),
    introduced_words: number(row.introduced_words),
    total_grammar: number(row.total_grammar),
    seen_grammar: number(row.seen_grammar),
  };
}

export async function getLevelMastery(levels: number[], client: HanyuClient): Promise<LevelMastery[]> {
  const { data, error } = await rpc(client, 'level_mastery', { p_levels: levels });
  if (error) throw createRepositoryError(error, 'No se pudo cargar tu avance por nivel');
  return rows(data).map(toMastery);
}

/**
 * Sube de nivel si el dominio lo permite. Nunca lanza: si la base falla, el
 * nivel se queda como estaba y Hoy carga igual. Si otra carga ya subió, se
 * devuelve el nivel que dice la base.
 */
export async function promoteIfReady(
  currentLevel: number,
  masteries: LevelMastery[],
  client: HanyuClient,
): Promise<{ promoted: boolean; current_level: number }> {
  if (nextLevelToPromote(currentLevel, masteries) === null) {
    return { promoted: false, current_level: currentLevel };
  }
  try {
    const { data, error } = await rpc(client, 'promote_level', { p_from: currentLevel });
    const row = rows(data)[0];
    if (error || !row) return { promoted: false, current_level: currentLevel };
    const level = Number(row.current_level);
    return {
      promoted: row.promoted === true,
      current_level: Number.isInteger(level) && level >= 1 ? level : currentLevel,
    };
  } catch {
    return { promoted: false, current_level: currentLevel };
  }
}

interface PaceSettings {
  current_level?: number;
  goal?: string;
  exam_level?: number | null;
  exam_date?: string | null;
  new_cards_per_day?: number;
}

/** Niveles cuyos recuentos necesita el ritmo de examen, o [] si no hay examen superior. */
export function paceLevels(settings: PaceSettings, currentLevel: number): number[] {
  const examLevel = settings.goal === 'exam' ? Number(settings.exam_level ?? 0) : 0;
  if (!settings.exam_date || examLevel <= currentLevel) return [];
  return range(currentLevel, examLevel);
}

export function paceFor(settings: PaceSettings, currentLevel: number, masteries: LevelMastery[]): ExamPace | null {
  return examPace({
    goal: settings.goal === 'exam' ? 'exam' : 'learn',
    exam_level: settings.exam_level ?? null,
    exam_date: settings.exam_date ?? null,
    current_level: currentLevel,
    today: toDateString(),
    base_new_per_day: Number(settings.new_cards_per_day ?? 10),
    masteries,
  });
}

/**
 * Palabras nuevas de hoy con el ritmo de examen, o null si no hay que
 * acelerar (o si algo falla: la cola usa entonces el ajuste del usuario).
 */
export async function resolveNewPerDay(client: HanyuClient): Promise<number | null> {
  try {
    const settings = await getSettings(client);
    const current = Number(settings.current_level ?? 1);
    const levels = paceLevels(settings, current);
    if (levels.length === 0) return null;
    const pace = paceFor(settings, current, await getLevelMastery(levels, client));
    return pace && pace.new_per_day > pace.base_new_per_day ? pace.new_per_day : null;
  } catch {
    return null;
  }
}

export async function addLevelDeck(level: number, client: HanyuClient): Promise<{ deck_id: string | null; created: boolean }> {
  const { data, error } = await rpc(client, 'add_level_deck', { p_level: level });
  if (error) throw createRepositoryError(error, 'No se pudo añadir el mazo del nivel');
  const row = rows(data)[0] ?? {};
  return { deck_id: row.deck_id ? String(row.deck_id) : null, created: row.created === true };
}

/** Cambio de nivel a mano (Tú): el nivel y su mazo. */
export async function setCurrentLevel(level: number, client: HanyuClient): Promise<void> {
  await updateSettings({ current_level: level, level_up_pending: false }, client);
  await addLevelDeck(level, client);
}

export async function acknowledgeLevelUp(client: HanyuClient): Promise<void> {
  await updateSettings({ level_up_pending: false }, client);
}

export async function getLevelOverview(client: HanyuClient): Promise<LevelOverview> {
  const settings = await getSettings(client);
  const current = Number(settings.current_level ?? 1);
  const examLevel = settings.goal === 'exam' && settings.exam_level ? Number(settings.exam_level) : null;
  const masteries = await getLevelMastery(range(1, Math.max(current + 1, examLevel ?? 0)), client);

  const mastery = masteries.find((entry) => entry.level === current) ?? toMastery({ level: current });
  const next = masteries.find((entry) => entry.level === current + 1);
  const nextLevel = next && next.total_words > 0 ? current + 1 : null;

  let nextDeckAdded = false;
  if (nextLevel !== null) {
    const { data, error } = await rpc(client, 'study_deck_levels', {});
    nextDeckAdded = !error && rows(data).some((row) => Number(row.hsk_level) === nextLevel);
  }

  const readiness = examLevel ? levelExamReadiness(masteries, examLevel) : null;
  return {
    current_level: current,
    mastery,
    status: levelUpStatus(mastery),
    next_level: nextLevel,
    next_deck_added: nextDeckAdded,
    exam: readiness ? { ...readiness, exam_date: settings.exam_date ?? null } : null,
    pace: paceFor(settings, current, masteries),
  };
}
