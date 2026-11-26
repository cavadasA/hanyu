// Línea de tiempo del audio de 听力: un único reproductor la recorre sin pausas ni saltos,
// y la pregunta que se ve en pantalla la decide `at_ms`, no un toque. Es determinista:
// los clips con su duración real, las veces que suena cada ítem (`plays`) y las pausas
// medidas en el mp3 de la muestra oficial de cada nivel (exam/hsk<n>/structure.json,
// docs/hsk/hsk<n>-3.0-estructura.md). Las partes de 听力 salen de la estructura.
//
// Dos formas de ítem además de la normal (clip × plays):
//   - grupo con aviso de inicio propio (`group_start`, HSK 3 L1): «现在开始第6到10题» antes
//     de su primera pregunta;
//   - texto compartido (`audio` de grupo, HSK 3 L3 29–30): un aviso, y por cada reproducción
//     el texto y cada pregunta seguida de su pausa.
import { examPartStructure, type ExamGroup, type ExamPartCode, type ExamStructure } from './types.ts';

export interface TimelineEntry {
  at_ms: number;
  kind: 'instruction' | 'example' | 'item';
  part: ExamPartCode;
  /** Índice de la pregunta dentro de la parte; -1 en instrucciones y ejemplos. */
  question_index: number;
  clip: string;
  play: number;
}

// Silencios medidos en los mp3 de las muestras que no dependen de la parte.
/** Tras la instrucción general, antes de la de L1 (HSK 2: 58,7 → 60,0 s). */
const AFTER_OPENING_MS = 1300;
/** Tras la instrucción de una parte, antes del ejemplo (HSK 2: 72,6 → 73,7 s). */
const AFTER_INSTRUCTION_MS = 1100;
/** Tras «现在开始第…题», antes del primer ítem (HSK 2: 3,4 / 3,2 / 3,3 s; HSK 3: 3,2 s). */
const AFTER_START_MS = 3300;
/** Tras «第29到30题是根据下面一段话», antes del texto (HSK 3: 1 299,8 → 1 301,0 s). */
const AFTER_SHARED_INTRO_MS = 1200;

export const pad2 = (value: number) => String(value).padStart(2, '0');

/** Clave del clip de la pregunta `index` (0, 1…) de una parte: `L2-q06`. */
export function itemClipKey(part: ExamPartCode, index: number): string {
  return `${part}-q${pad2(index + 1)}`;
}

/** Aviso de inicio del grupo `group` (0, 1…) de una parte con `group_start`: `L1-start-2`. */
export const groupStartClipKey = (part: ExamPartCode, group: number) => `${part}-start-${group + 1}`;
/** Aviso y texto del bloque compartido `shared` (0, 1…) de una parte: `L3-shared-1`, `L3-s1`. */
export const sharedIntroClipKey = (part: ExamPartCode, shared: number) => `${part}-shared-${shared + 1}`;
export const sharedTextClipKey = (part: ExamPartCode, shared: number) => `${part}-s${shared + 1}`;

/** Códigos de las partes de 听力 del nivel: `['L1', 'L2', 'L3']`. */
export function listeningParts(structure: ExamStructure): ExamPartCode[] {
  return structure.sections.find(section => section.code === 'listening')?.parts.map(part => `L${part.code}`) ?? [];
}

function partGroups(groups: ExamGroup[], part: ExamPartCode) {
  return groups.filter(group => group.part === part);
}

function hasExample(groups: ExamGroup[], part: ExamPartCode): boolean {
  return partGroups(groups, part).some(group => 'example' in group && group.example);
}

export const sharedAudio = (group: ExamGroup) => (group.kind === 'audio_choice' ? group.audio : undefined);

type Step =
  | { kind: 'group_start'; clip: string }
  | { kind: 'item'; clip: string; question_index: number }
  | { kind: 'shared'; intro: string; text: string; questions: Array<{ clip: string; question_index: number }> };

/** Lo que suena de una parte tras su aviso de inicio, grupo a grupo. */
function partSteps(groups: ExamGroup[], part: ExamPartCode, structure: ExamStructure): Step[] {
  const groupStart = examPartStructure(structure, part).group_start === true;
  const steps: Step[] = [];
  let question = 0;
  let shared = 0;
  partGroups(groups, part).forEach((group, index) => {
    if (groupStart && index > 0) steps.push({ kind: 'group_start', clip: groupStartClipKey(part, index) });
    if (sharedAudio(group)) {
      steps.push({
        kind: 'shared',
        intro: sharedIntroClipKey(part, shared),
        text: sharedTextClipKey(part, shared),
        questions: group.items.map(() => ({ clip: itemClipKey(part, question), question_index: question++ })),
      });
      shared += 1;
      return;
    }
    group.items.forEach(() => {
      steps.push({ kind: 'item', clip: itemClipKey(part, question), question_index: question });
      question += 1;
    });
  });
  return steps;
}

/** Todos los clips que necesita la línea de tiempo de una forma, en orden de aparición. */
export function listeningClipKeys(groups: ExamGroup[], structure: ExamStructure): string[] {
  const keys = ['opening'];
  for (const part of listeningParts(structure)) {
    keys.push(`${part}-instruction`);
    if (hasExample(groups, part)) keys.push(`${part}-example`);
    keys.push(`${part}-start`);
    for (const step of partSteps(groups, part, structure)) {
      if (step.kind === 'shared') keys.push(step.intro, step.text, ...step.questions.map(entry => entry.clip));
      else keys.push(step.clip);
    }
  }
  keys.push('closing');
  return keys;
}

/** Tope de 听力 del nivel (el mp3 de la muestra redondeado al minuto siguiente). */
export function listeningMaxMs(structure: ExamStructure): number {
  const max = structure.sections.find(section => section.code === 'listening')?.max_audio_ms;
  if (!max) throw new Error(`La estructura de HSK ${structure.hsk_level} no declara max_audio_ms`);
  return max;
}

export function buildListeningTimeline(
  groups: ExamGroup[],
  structure: ExamStructure,
  clipMs: Record<string, number>,
): TimelineEntry[] {
  const parts = listeningParts(structure);
  const timeline: TimelineEntry[] = [];
  let at = 0;

  const duration = (clip: string) => {
    const ms = clipMs[clip];
    if (!Number.isFinite(ms) || ms <= 0) throw new Error(`El clip ${clip} no tiene duración`);
    return ms;
  };
  const say = (part: ExamPartCode, clip: string, after: number) => {
    timeline.push({ at_ms: at, kind: 'instruction', part, question_index: -1, clip, play: 1 });
    at += duration(clip) + after;
  };

  say(parts[0], 'opening', AFTER_OPENING_MS);

  for (const part of parts) {
    const shape = examPartStructure(structure, part);
    const plays = shape.plays ?? 1;
    const between = shape.pause_between_plays_ms ?? 0;
    const after = shape.pause_after_item_ms ?? 0;
    const gap = shape.question_gap_ms ?? 0;
    const repeat = (kind: 'example' | 'item', clip: string, question_index: number) => {
      for (let play = 1; play <= plays; play += 1) {
        timeline.push({ at_ms: at, kind, part, question_index, clip, play });
        at += duration(clip) + (play < plays ? between : after);
      }
    };

    say(part, `${part}-instruction`, AFTER_INSTRUCTION_MS);
    if (hasExample(groups, part)) repeat('example', `${part}-example`, -1);
    say(part, `${part}-start`, AFTER_START_MS);
    for (const step of partSteps(groups, part, structure)) {
      if (step.kind === 'group_start') {
        say(part, step.clip, AFTER_START_MS);
      } else if (step.kind === 'item') {
        repeat('item', step.clip, step.question_index);
      } else {
        say(part, step.intro, AFTER_SHARED_INTRO_MS);
        for (let play = 1; play <= plays; play += 1) {
          timeline.push({ at_ms: at, kind: 'item', part, question_index: step.questions[0].question_index, clip: step.text, play });
          at += duration(step.text) + gap;
          for (const question of step.questions) {
            timeline.push({ at_ms: at, kind: 'item', part, question_index: question.question_index, clip: question.clip, play });
            at += duration(question.clip) + after;
          }
        }
      }
    }
  }

  say(parts[parts.length - 1], 'closing', 0);

  const max = listeningMaxMs(structure);
  if (at > max) {
    throw new Error(`听力 dura ${Math.round(at / 1000)} s: pasa de los ${Math.round(max / 60_000)} min`);
  }
  return timeline;
}
