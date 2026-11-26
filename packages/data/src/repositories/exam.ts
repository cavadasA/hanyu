// Simulacro por nivel (formato 3.0, planes 12 y 18). La forma llega del servidor sin respuestas y el
// intento se corrige en el servidor (get_exam_form / submit_exam_attempt): el cliente
// nunca sabe qué opción era la buena hasta que ha entregado.
import type { ExamGroup, ExamPartCode, ExamSectionCode, TimelineEntry } from '@hanyu/domain';
import type { HanyuClient } from '../client';
import { createRepositoryError } from './shared';

/**
 * Un grupo tal como lo sirve get_exam_form: igual que en el repositorio pero sin `answer`
 * en sus preguntas; el ejemplo trae su respuesta como `shown_answer`.
 */
export type ServedExamGroup = ExamGroup & { slug: string };

export interface ExamMedia {
  /** Clips de 听力 por clave de la línea de tiempo: `media/<sha256>.m4a`. */
  audio: Record<string, { path: string; duration_ms: number; url: string }>;
  images: Record<string, { path: string; url: string }>;
  /** SVG de los caracteres incompletos de 书写 1, por `<slug>:<índice|example>`. */
  characters: Record<string, string>;
}

/** Lo que la app necesita de la estructura del nivel: los minutos de cada fase. */
export interface ServedExamStructure {
  total_minutes: number;
  answer_sheet_minutes: number;
  /** En el orden del examen; HSK 1 no tiene `writing`. */
  sections: Array<{ code: ExamSectionCode; title: string; minutes: number }>;
}

export interface ServedExamForm {
  level: number;
  code: string;
  content: { code: string; level: number; groups: ServedExamGroup[] };
  timeline: TimelineEntry[];
  media: ExamMedia;
  structure: ServedExamStructure;
  /** El usuario ya completó esta forma: el resultado no cuenta como estimación de nivel. */
  repeated: boolean;
}

export type ExamScope = 'part' | 'section' | 'full';
/** Índice de la opción elegida, carácter escrito (handwrite), frase (sentence), o null si no se respondió. */
export type ExamResponse = number | string | null;

export interface ExamAttemptInput {
  level: number;
  form_code: string;
  scope: ExamScope;
  /** La parte (`'R2'`) con scope 'part'; la sección (`'reading'`) con scope 'section'. */
  part_code?: ExamPartCode | null;
  started_at: string;
  answers: Record<string, ExamResponse[]>;
}

export interface ScoreLine {
  correct: number;
  total: number;
  percent: number;
}

export interface ExamAttempt {
  id: string;
  level: number;
  form_code: string;
  scope: ExamScope;
  part_code: string | null;
  started_at: string;
  finished_at: string;
  answers: Record<string, ExamResponse[]>;
  section_scores: Partial<Record<ExamSectionCode, ScoreLine>>;
  part_scores: Partial<Record<ExamPartCode, ScoreLine>>;
  total_percent: number;
  repeated: boolean;
  /** Solo al entregar: cada pregunta de 造句 con lo escrito, si cuenta y la frase de referencia. */
  sentence_review?: Array<{ slug: string; index: number; word: string; given: ExamResponse; correct: boolean; reference: string }>;
}

export async function getExamForm(level: number, form: string | null, client: HanyuClient): Promise<ServedExamForm | null> {
  const { data, error } = await (client.rpc as any)('get_exam_form', { p_level: level, p_form: form });
  if (error) throw createRepositoryError(error, 'No se pudo cargar el simulacro');
  if (!data) return null;
  const served = data as ServedExamForm;
  // Sin estructura no hay minutos para las fases: mejor un error claro que un examen a ciegas.
  if (!served.structure?.sections?.length) {
    throw createRepositoryError({ message: `El simulacro de HSK ${served.level} no tiene estructura en el servidor` }, 'No se pudo cargar el simulacro');
  }
  const url = (path: string) => {
    const [bucket, ...object] = path.split('/');
    return client.storage.from(bucket).getPublicUrl(object.join('/')).data.publicUrl;
  };
  const withUrls = <T extends { path: string }>(entries: Record<string, T> | undefined) =>
    Object.fromEntries(Object.entries(entries ?? {}).map(([key, entry]) => [key, { ...entry, url: url(entry.path) }]));
  return {
    ...served,
    media: {
      audio: withUrls(served.media?.audio),
      images: withUrls(served.media?.images),
      characters: served.media?.characters ?? {},
    },
  };
}

/**
 * Las respuestas por índice de pregunta: un array por grupo de la forma, con null en
 * las que no se respondieron. Ninguna pregunta falta: el servidor las cuenta todas.
 */
export function answersByIndex(
  form: ServedExamForm,
  picks: Record<string, Record<number, ExamResponse>>,
): Record<string, ExamResponse[]> {
  return Object.fromEntries(form.content.groups.map(group => [
    group.slug,
    group.items.map((_, index) => picks[group.slug]?.[index] ?? null),
  ]));
}

export async function submitExamAttempt(attempt: ExamAttemptInput, client: HanyuClient): Promise<ExamAttempt> {
  const { data, error } = await (client.rpc as any)('submit_exam_attempt', {
    p_attempt: { ...attempt, part_code: attempt.part_code ?? null },
  });
  if (error) throw createRepositoryError(error, 'No se pudo entregar el simulacro');
  return data as ExamAttempt;
}

export async function listExamAttempts(level: number, client: HanyuClient): Promise<ExamAttempt[]> {
  const { data, error } = await (client.from as any)('exam_attempt')
    .select('*')
    .eq('level', level)
    .order('finished_at', { ascending: true });
  if (error) throw createRepositoryError(error, 'No se pudieron leer los simulacros');
  return (data ?? []) as ExamAttempt[];
}
