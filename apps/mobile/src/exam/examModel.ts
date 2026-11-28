// Lo que el simulacro necesita calcular sin pintar nada: numeración de las preguntas como
// en la hoja de respuestas, la entrada activa de 听力 por reloj, cuándo acaba 听力 y
// qué medios hay que descargar antes de empezar.
import type { ServedExamForm, ServedExamStructure } from '@hanyu/data';
import type { TimelineEntry } from '@hanyu/domain';

export type TimedPhase = 'listening' | 'answer_sheet' | 'reading' | 'writing';

/**
 * Las fases del examen del nivel, en orden: 听力, la hoja de respuestas y las secciones que
 * vienen detrás (HSK 1 acaba en 阅读). Las da la estructura que sirve get_exam_form.
 */
export function examPhases(structure: ServedExamStructure): TimedPhase[] {
  const rest = structure.sections.map(section => section.code).filter(code => code !== 'listening');
  return ['listening', 'answer_sheet', ...rest];
}

/** Minutos de una fase tras 听力, de la portada de la muestra de su nivel. */
export function phaseMinutes(structure: ServedExamStructure, phase: Exclude<TimedPhase, 'listening'>): number {
  if (phase === 'answer_sheet') return structure.answer_sheet_minutes;
  const section = structure.sections.find(entry => entry.code === phase);
  if (!section) throw new Error(`HSK sin sección ${phase}`);
  return section.minutes;
}

export const questionKey = (slug: string, index: number) => `${slug}:${index}`;

export function questionNumbers(form: Pick<ServedExamForm, 'content'>): Record<string, number> {
  const numbers: Record<string, number> = {};
  let next = 1;
  for (const group of form.content.groups) {
    group.items.forEach((_, index) => {
      numbers[questionKey(group.slug, index)] = next;
      next += 1;
    });
  }
  return numbers;
}

/** Índice de la última entrada que ya ha empezado, o -1 antes de la primera. */
export function activeEntryAt(timeline: TimelineEntry[], elapsedMs: number): number {
  let active = -1;
  for (let index = 0; index < timeline.length; index += 1) {
    if (timeline[index].at_ms <= elapsedMs) active = index;
    else break;
  }
  return active;
}

export function listeningEndMs(form: Pick<ServedExamForm, 'timeline' | 'media'>): number {
  const last = form.timeline[form.timeline.length - 1];
  if (!last) return 0;
  return last.at_ms + (form.media.audio[last.clip]?.duration_ms ?? 0);
}

export function mediaUrls(form: Pick<ServedExamForm, 'media'>): string[] {
  return [...new Set([
    ...Object.values(form.media.audio).map(clip => clip.url),
    ...Object.values(form.media.images).map(image => image.url),
  ])];
}

/**
 * El nivel del simulacro si la ruta no lo dice: el del simulacro a medias, si hay uno; si
 * no, el del examen que prepara el usuario o, si no prepara ninguno, su nivel actual. Solo
 * niveles que la app ofrece (1–3). Antes abría en el nivel del examen y el intento a medias
 * de otro nivel no se veía.
 */
export function examDefaultLevel(
  settings: { goal?: string | null; exam_level?: number | null; current_level?: number | null } | null,
  offered: readonly number[],
  inProgress: { level: number } | null = null,
): number {
  if (inProgress && offered.includes(inProgress.level)) return inProgress.level;
  const wanted = settings?.goal === 'exam' && settings.exam_level ? settings.exam_level : settings?.current_level;
  return wanted && offered.includes(wanted) ? wanted : offered[0];
}

/** `?level=3` de la ruta, si es un nivel ofrecido; si no, null. */
export function parseExamLevel(value: string | string[] | undefined, offered: readonly number[]): number | null {
  const level = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(level) && offered.includes(level) ? level : null;
}
