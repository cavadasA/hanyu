// Modelo del contenido del simulacro con formato 3.0, para cualquier nivel
// (docs/hsk/hsk<n>-3.0-estructura.md). Un grupo es lo que comparte estímulo en el examen:
// las 3 imágenes de una pregunta, las 6 imágenes de un grupo, un banco de 6 palabras, un
// texto con dos preguntas... En las partes de una pregunta por estímulo un grupo reúne
// varias preguntas seguidas.
//
// El código trabaja con el **tipo** de parte (`kind`), no con su código: L2 es
// `image_match` en HSK 2 y `audio_choice` en HSK 1. El tipo de cada parte lo declara la
// estructura del nivel (exam/hsk<n>/structure.json) y el cargador lo copia en cada grupo.

export type ExamPartKind =
  | 'image_triple'
  | 'image_match'
  | 'audio_choice'
  | 'bank_match'
  | 'bank_fill'
  | 'passage_choice'
  | 'component'
  | 'handwrite'
  | 'sentence';

export const EXAM_PART_KINDS: ExamPartKind[] = [
  'image_triple', 'image_match', 'audio_choice', 'bank_match', 'bank_fill',
  'passage_choice', 'component', 'handwrite', 'sentence',
];

/** `L1`…`L4`, `R1`…`R4`, `W1`, `W2`: sección (L, R, W) y número de parte en su nivel. */
export type ExamPartCode = string;

export interface Printed {
  zh: string;
  /** Obligatorio en los niveles con pinyin impreso (HSK 1 y 2); ausente en los demás. */
  pinyin?: string;
}

export interface ExamLine extends Printed {
  speaker: 'F' | 'M';
}

type Abc = 0 | 1 | 2;
type ThreeOptions = [Printed, Printed, Printed];

export type ExamGroupBody =
  | {
      kind: 'image_triple';
      example?: { audio: ExamLine[]; images: [string, string, string]; answer: Abc };
      items: Array<{ audio: ExamLine[]; images: [string, string, string]; answer: Abc }>;
    }
  | {
      kind: 'image_match';
      images: string[];
      example?: { stimulus: ExamLine[] | Printed; answer: number };
      items: Array<{ audio?: ExamLine[]; text?: Printed; answer: number }>;
    }
  | {
      kind: 'audio_choice';
      /** Texto compartido por todas las preguntas del grupo (HSK 3, 29–30); sus preguntas no llevan audio propio. */
      audio?: ExamLine[];
      example?: { audio: ExamLine[]; question?: ExamLine; options: ThreeOptions; answer: Abc };
      /** `question` existe si la parte separa texto y pregunta (`question_gap_ms` en la estructura). */
      items: Array<{ audio?: ExamLine[]; question?: ExamLine; options: ThreeOptions; answer: Abc }>;
    }
  | {
      kind: 'bank_match' | 'bank_fill';
      bank: Printed[];
      example?: { text: Printed; answer: number };
      items: Array<{ text: Printed; answer: number }>;
    }
  | {
      kind: 'passage_choice';
      /** Texto compartido (HSK 3, 57–58 y 59–60); sus preguntas no llevan texto propio. */
      passage?: Printed;
      items: Array<{ passage?: Printed; question: Printed; options: ThreeOptions; answer: Abc }>;
    }
  | {
      kind: 'component';
      /** Componentes (亻, 讠, 日…). */
      bank: string[];
      example?: { word: Printed; target_index: 0 | 1; answer: number };
      items: Array<{ word: Printed; target_index: 0 | 1; answer: number }>;
    }
  | {
      kind: 'handwrite';
      /** `answer` es un único carácter; `blank_pinyin`, su pinyin, va sobre el hueco en los niveles sin pinyin impreso. */
      items: Array<{ sentence: Printed; blank_pinyin?: string; answer: string }>;
    }
  | {
      kind: 'sentence';
      /** 造句: `answer` es una frase de referencia, no la única correcta (ver `examSentenceIssues`). */
      example?: { word: Printed; answer: string };
      items: Array<{ word: Printed; answer: string }>;
    };

export type ExamGroup = ExamGroupBody & { part: ExamPartCode };

export interface ExamForm {
  code: string;
  /** Nivel HSK de la forma: el de su carpeta exam/hsk<n>/. */
  level: number;
  groups: Array<ExamGroup & { slug: string }>;
}

export interface ExamGroupShape {
  options: number;
  example_uses: number;
  questions: number;
  /** Las preguntas del grupo comparten un texto o audio (no un banco de opciones). */
  shared_stimulus?: boolean;
}

export type ExamAnswerKind = 'image' | 'text' | 'bank' | 'handwrite' | 'sentence';

export interface ExamStructurePart {
  code: string;
  kind: ExamPartKind;
  question_count: number;
  format: string | null;
  description_es: string;
  answer_kind: ExamAnswerKind;
  has_example: boolean;
  group_shapes: ExamGroupShape[];
  /** 听力: cada grupo tras el primero tiene su propio aviso de inicio. */
  group_start?: boolean;
  plays?: number;
  instruction_ms?: number;
  pause_between_plays_ms?: number;
  question_gap_ms?: number;
  pause_after_item_ms?: number;
}

export type ExamSectionCode = 'listening' | 'reading' | 'writing';

export interface ExamStructureSection {
  code: ExamSectionCode;
  title: string;
  minutes: number;
  measured_audio_ms?: number;
  /** Tope de 听力: el mp3 de la muestra redondeado al minuto siguiente. */
  max_audio_ms?: number;
  parts: ExamStructurePart[];
}

/** Escala oficial de CTI. Hoy no existe para el 3.0 (`official_scale: null`). */
export interface OfficialScale {
  per_section_max: number;
  pass: number;
}

export interface ExamStructure {
  hsk_level: number;
  format_version: string;
  source: string;
  source_note: string;
  total_minutes: number;
  answer_sheet_minutes: number;
  personal_info_minutes: number;
  official_scale: OfficialScale | null;
  /** El examen imprime pinyin sobre el texto (HSK 1 y 2) o no (HSK 3). */
  printed_pinyin: boolean;
  sections: ExamStructureSection[];
}

export interface HanziDecomposition {
  /** Descripción IDS de Make Me a Hanzi, p. ej. `⿰亻十`. */
  decomposition: string;
  /** Para cada trazo, la ruta del componente al que pertenece en `decomposition`. */
  matches: Array<number[] | null>;
}

const SECTION_OF: Record<string, ExamSectionCode> = { L: 'listening', R: 'reading', W: 'writing' };
const LETTER_OF: Record<ExamSectionCode, string> = { listening: 'L', reading: 'R', writing: 'W' };

export function examSectionOf(part: ExamPartCode): ExamSectionCode {
  return SECTION_OF[part[0]];
}

/** La entrada de la estructura de una parte (`'L2'` → listening, parte `'2'`). */
export function examPartStructure(structure: ExamStructure, part: ExamPartCode): ExamStructurePart {
  const section = structure.sections.find(entry => entry.code === examSectionOf(part));
  const found = section?.parts.find(entry => entry.code === part.slice(1));
  if (!found) {
    throw new Error(`La estructura de HSK ${structure.hsk_level} no declara la parte ${part}`);
  }
  return found;
}

/** Los códigos de parte de un nivel, en el orden del examen: `['L1', …, 'R4']`. */
export function examPartCodes(structure: ExamStructure): ExamPartCode[] {
  return structure.sections.flatMap(section => section.parts.map(part => `${LETTER_OF[section.code]}${part.code}`));
}

export function examPartKind(structure: ExamStructure, part: ExamPartCode): ExamPartKind {
  return examPartStructure(structure, part).kind;
}

/** Tipos cuyas preguntas se responden con A/B/C propias de la pregunta. */
export const ABC_KINDS: ExamPartKind[] = ['image_triple', 'audio_choice', 'passage_choice'];
/** Tipos en los que cada opción del grupo se usa una vez. */
export const EXCLUSIVE_KINDS: ExamPartKind[] = ['image_match', 'bank_match', 'bank_fill', 'component'];

const SECTION_TITLES: Record<ExamSectionCode, string> = { listening: '听力', reading: '阅读', writing: '书写' };

/** Título de una parte como en el examen: `'R3'` → `'阅读 3'`. */
export function examPartTitle(part: ExamPartCode): string {
  return `${SECTION_TITLES[examSectionOf(part)]} ${part.slice(1)}`;
}
