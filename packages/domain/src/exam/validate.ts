// Reglas deterministas del contenido del simulacro (formato 3.0). Cada forma se valida
// contra su propio nivel (`form.level`, que sale de su carpeta exam/hsk<n>/) y contra la
// estructura de ese nivel (exam/hsk<n>/structure.json). Como validateReading y
// validateGrammarEntry, una lista vacía es la única condición para publicar una forma.
// La forma de cada grupo (cuántas opciones, si hay ejemplo, cuántas preguntas, si comparten
// texto) y el tipo de cada parte salen de la estructura, no de constantes de aquí.
import { vocabularyFindings } from '../reading/vocabulary.ts';
import { directComponents } from './components.ts';
import { examSentenceIssues } from './sentence.ts';
import {
  ABC_KINDS,
  examPartCodes,
  examPartStructure,
  type ExamForm,
  type ExamGroup,
  type ExamGroupShape,
  type ExamLine,
  type ExamPartCode,
  type ExamStructure,
  type ExamStructurePart,
  type HanziDecomposition,
  type Printed,
} from './types.ts';

export type ExamIssueKind =
  | 'wrong_count'
  | 'answer_reused'
  | 'answer_out_of_range'
  | 'unknown_vocabulary'
  | 'word_above_level'
  | 'missing_pinyin'
  | 'pinyin_not_printed'
  | 'blank_missing'
  | 'answers_unbalanced'
  | 'image_unknown'
  | 'component_not_in_character'
  | 'component_ambiguous'
  | 'handwrite_not_allowed'
  | 'handwrite_not_single'
  | 'structure_level_mismatch'
  | 'kind_mismatch'
  | 'question_invalid'
  | 'shared_stimulus_invalid'
  | 'sentence_invalid';

export interface ExamIssue {
  kind: ExamIssueKind;
  group?: string;
  question_index?: number;
  detail?: string;
}

export interface ExamValidationContext {
  /** Diccionario del corpus; se admite hasta el nivel de la forma, como en las lecturas. */
  dictionary: Array<{ hanzi: string; hsk_level: number }>;
  /** Caracteres de escritura (书写字) que el examen puede pedir a mano. */
  handwriting: Set<string>;
  /** Make Me a Hanzi: descomposición y trazos por componente. */
  decomposition: Record<string, HanziDecomposition>;
  /** La estructura del nivel de la forma. */
  structure: ExamStructure;
  /** Claves de los manifiestos de imagen. */
  images: Set<string>;
}

const BLANK = /（\s*）/;
/** En las partes A/B/C ninguna letra puede ser la respuesta de más del 45 % de las preguntas. */
const MAX_LETTER_SHARE = 0.45;

type Report = (issue: Omit<ExamIssue, 'group'>) => void;

function vocabularyChecker(ctx: ExamValidationContext, level: number) {
  // Regla común (reading/vocabulary.ts): todo el diccionario, como el móvil,
  // y las mitades de un verbo separable del nivel cuentan como vocabulario.
  return (zh: string, report: Report, question_index?: number) => {
    for (const finding of vocabularyFindings(zh, ctx.dictionary, level)) {
      report(
        finding.kind === 'word_above_level'
          ? { kind: 'word_above_level', question_index, detail: `${finding.text} (HSK ${finding.level})` }
          : { kind: 'unknown_vocabulary', question_index, detail: finding.text },
      );
    }
  };
}

type Vocabulary = ReturnType<typeof vocabularyChecker>;

/** Pinyin según la estructura: obligatorio si el nivel lo imprime; si no, no se guarda. */
function checkPinyin(texts: Printed[], ctx: ExamValidationContext, report: Report, question_index?: number) {
  for (const text of texts) {
    const has = Boolean(text.pinyin?.trim());
    if (ctx.structure.printed_pinyin && !has) report({ kind: 'missing_pinyin', question_index, detail: text.zh });
    if (!ctx.structure.printed_pinyin && text.pinyin !== undefined) {
      report({ kind: 'pinyin_not_printed', question_index, detail: text.zh });
    }
  }
}

function checkPrinted(
  texts: Printed[],
  ctx: ExamValidationContext,
  report: Report,
  vocabulary: Vocabulary,
  question_index?: number,
) {
  checkPinyin(texts, ctx, report, question_index);
  for (const text of texts) vocabulary(text.zh, report, question_index);
}

/** Respuestas de un grupo con banco u opciones compartidas: en rango y cada una una sola vez. */
function checkSharedAnswers(answers: number[], options: number, report: Report, hasExample: boolean) {
  const seen = new Map<number, number>();
  answers.forEach((answer, position) => {
    // Con ejemplo, la posición 0 es el ejemplo; las preguntas empiezan en 0 después.
    const question_index = hasExample ? (position === 0 ? undefined : position - 1) : position;
    if (!Number.isInteger(answer) || answer < 0 || answer >= options) {
      report({ kind: 'answer_out_of_range', question_index, detail: String(answer) });
      return;
    }
    if (seen.has(answer)) {
      report({ kind: 'answer_reused', question_index, detail: String(answer) });
    }
    seen.set(answer, position);
  });
}

/** Grupos con opciones compartidas: su forma es la de la estructura con o sin ejemplo. */
function checkShape(
  group: { part: ExamPartCode; example?: unknown; items: unknown[] },
  options: number,
  spec: ExamStructurePart,
  report: Report,
): void {
  const usesExample = group.example ? 1 : 0;
  const candidates = spec.group_shapes.filter(shape => shape.example_uses === usesExample);
  if (candidates.length === 0) {
    report({ kind: 'wrong_count', detail: `${group.part}: ningún grupo de la estructura ${group.example ? 'lleva' : 'va sin'} ejemplo` });
    return;
  }
  const shape: ExamGroupShape = candidates.find(entry => entry.options === options) ?? candidates[0];
  if (options !== shape.options) {
    report({ kind: 'wrong_count', detail: `${group.part}: ${options} opciones, la estructura pide ${shape.options}` });
  }
  if (group.items.length !== shape.questions) {
    report({ kind: 'wrong_count', detail: `${group.part}: ${group.items.length} preguntas, la estructura pide ${shape.questions}` });
  }
}

function checkImages(keys: string[], ctx: ExamValidationContext, report: Report, question_index?: number) {
  for (const key of keys) {
    if (!ctx.images.has(key)) {
      report({ kind: 'image_unknown', question_index, detail: key });
    }
  }
}

function checkAbc(answer: number, options: unknown[], report: Report, question_index?: number) {
  if (options.length !== 3) {
    report({ kind: 'wrong_count', question_index, detail: `${options.length} opciones` });
  }
  if (answer !== 0 && answer !== 1 && answer !== 2) {
    report({ kind: 'answer_out_of_range', question_index, detail: String(answer) });
  }
}

/** En 听力, la pregunta va aparte (en audio) si la parte mide una pausa entre texto y pregunta. */
function checkQuestion(question: ExamLine | undefined, spec: ExamStructurePart, report: Report, question_index?: number) {
  const expected = spec.question_gap_ms !== undefined;
  if (expected && !question) report({ kind: 'question_invalid', question_index, detail: 'falta la pregunta en audio' });
  if (!expected && question) report({ kind: 'question_invalid', question_index, detail: 'esta parte no tiene pregunta aparte' });
}

/** Un texto de grupo excluye el de cada pregunta; sin él, cada pregunta necesita el suyo. */
function checkSharedStimulus(shared: boolean, own: boolean[], spec: ExamStructurePart, report: Report) {
  if (shared && !spec.group_shapes.some(shape => shape.shared_stimulus)) {
    report({ kind: 'shared_stimulus_invalid', detail: 'la estructura no tiene grupos de texto compartido' });
  }
  own.forEach((has, question_index) => {
    if (shared && has) report({ kind: 'shared_stimulus_invalid', question_index, detail: 'texto propio en un grupo de texto compartido' });
    if (!shared && !has) report({ kind: 'shared_stimulus_invalid', question_index, detail: 'pregunta sin texto' });
  });
}

const lines = (audio: ExamLine[] | undefined): Printed[] => audio ?? [];
const fill = (text: string, word: string) => text.replace(BLANK, word);

export function validateExamGroup(group: ExamGroup, ctx: ExamValidationContext, level: number): ExamIssue[] {
  const issues: ExamIssue[] = [];
  const report: Report = issue => issues.push(issue);
  const vocabulary = vocabularyChecker(ctx, level);

  let spec: ExamStructurePart;
  try {
    spec = examPartStructure(ctx.structure, group.part);
  } catch {
    return [{ kind: 'kind_mismatch', detail: `HSK ${ctx.structure.hsk_level} no tiene la parte ${group.part}` }];
  }
  if (group.kind !== spec.kind) {
    return [{ kind: 'kind_mismatch', detail: `${group.part} es ${spec.kind}, el grupo es ${group.kind}` }];
  }

  switch (group.kind) {
    case 'image_triple': {
      const options = spec.group_shapes[0].options;
      if (group.example) {
        checkImages(group.example.images, ctx, report);
        checkPrinted(group.example.audio, ctx, report, vocabulary);
      }
      group.items.forEach((item, index) => {
        if (item.images.length !== options) {
          report({ kind: 'wrong_count', question_index: index, detail: `${item.images.length} imágenes` });
        }
        checkImages(item.images, ctx, report, index);
        checkPrinted(item.audio, ctx, report, vocabulary, index);
        checkAbc(item.answer, [0, 1, 2], report, index);
      });
      break;
    }
    case 'image_match': {
      checkShape(group, group.images.length, spec, report);
      checkImages(group.images, ctx, report);
      if (group.example) {
        const stimulus = group.example.stimulus;
        checkPrinted(Array.isArray(stimulus) ? stimulus : [stimulus], ctx, report, vocabulary);
      }
      group.items.forEach((item, index) => {
        checkPrinted([...lines(item.audio), ...(item.text ? [item.text] : [])], ctx, report, vocabulary, index);
      });
      checkSharedAnswers(
        [...(group.example ? [group.example.answer] : []), ...group.items.map(item => item.answer)],
        group.images.length,
        report,
        Boolean(group.example),
      );
      break;
    }
    case 'audio_choice': {
      const shared = Boolean(group.audio);
      checkSharedStimulus(shared, group.items.map(item => Boolean(item.audio?.length)), spec, report);
      if (group.audio) checkPrinted(group.audio, ctx, report, vocabulary);
      if (group.example) {
        const example = group.example;
        checkQuestion(example.question, spec, report);
        checkPrinted([...example.audio, ...(example.question ? [example.question] : []), ...example.options], ctx, report, vocabulary);
      }
      group.items.forEach((item, index) => {
        checkQuestion(item.question, spec, report, index);
        checkAbc(item.answer, item.options, report, index);
        checkPrinted(
          [...lines(item.audio), ...(item.question ? [item.question] : []), ...item.options],
          ctx, report, vocabulary, index,
        );
      });
      break;
    }
    case 'bank_match':
    case 'bank_fill': {
      checkShape(group, group.bank.length, spec, report);
      checkPrinted(group.bank, ctx, report, vocabulary);
      const entries = [...(group.example ? [group.example] : []), ...group.items];
      entries.forEach((entry, position) => {
        const question_index = group.example ? (position === 0 ? undefined : position - 1) : position;
        checkPinyin([entry.text], ctx, report, question_index);
        if (group.kind === 'bank_fill') {
          if (!BLANK.test(entry.text.zh)) {
            report({ kind: 'blank_missing', question_index });
            return;
          }
          vocabulary(fill(entry.text.zh, group.bank[entry.answer]?.zh ?? ''), report, question_index);
        } else {
          vocabulary(entry.text.zh, report, question_index);
        }
      });
      checkSharedAnswers(entries.map(entry => entry.answer), group.bank.length, report, Boolean(group.example));
      break;
    }
    case 'passage_choice': {
      const shared = Boolean(group.passage);
      checkSharedStimulus(shared, group.items.map(item => Boolean(item.passage)), spec, report);
      if (group.passage) checkPrinted([group.passage], ctx, report, vocabulary);
      group.items.forEach((item, index) => {
        checkAbc(item.answer, item.options, report, index);
        checkPrinted([...(item.passage ? [item.passage] : []), item.question, ...item.options], ctx, report, vocabulary, index);
      });
      break;
    }
    case 'component': {
      checkShape(group, group.bank.length, spec, report);
      const entries = [...(group.example ? [group.example] : []), ...group.items];
      entries.forEach((entry, position) => {
        const question_index = group.example ? (position === 0 ? undefined : position - 1) : position;
        checkPrinted([entry.word], ctx, report, vocabulary, question_index);
        const target = Array.from(entry.word.zh)[entry.target_index];
        const component = group.bank[entry.answer];
        if (!target || component === undefined) {
          return;
        }
        const decomposition = ctx.decomposition[target]?.decomposition ?? '';
        // Solo cuentan los hijos directos: es lo que incompleteCharacterSvg sabe quitar.
        const occurrences = directComponents(decomposition).filter(part => part === component).length;
        if (occurrences === 0) {
          report({ kind: 'component_not_in_character', question_index, detail: `${component} ∉ ${target}` });
        } else if (occurrences > 1) {
          report({ kind: 'component_ambiguous', question_index, detail: `${component} ×${occurrences} en ${target}` });
        }
      });
      checkSharedAnswers(entries.map(entry => entry.answer), group.bank.length, report, Boolean(group.example));
      break;
    }
    case 'handwrite': {
      group.items.forEach((item, index) => {
        checkPinyin([item.sentence], ctx, report, index);
        // Sin pinyin impreso, el del hueco es obligatorio; con pinyin impreso, sobra.
        if (!ctx.structure.printed_pinyin && !item.blank_pinyin?.trim()) {
          report({ kind: 'missing_pinyin', question_index: index, detail: `hueco de ${item.sentence.zh}` });
        }
        if (ctx.structure.printed_pinyin && item.blank_pinyin !== undefined) {
          report({ kind: 'pinyin_not_printed', question_index: index, detail: `hueco de ${item.sentence.zh}` });
        }
        if (!BLANK.test(item.sentence.zh)) {
          report({ kind: 'blank_missing', question_index: index });
        }
        if (Array.from(item.answer).length !== 1) {
          report({ kind: 'handwrite_not_single', question_index: index, detail: item.answer });
        } else if (!ctx.handwriting.has(item.answer)) {
          report({ kind: 'handwrite_not_allowed', question_index: index, detail: item.answer });
        }
        vocabulary(fill(item.sentence.zh, item.answer), report, index);
      });
      break;
    }
    case 'sentence': {
      const entries = [...(group.example ? [group.example] : []), ...group.items];
      entries.forEach((entry, position) => {
        const question_index = group.example ? (position === 0 ? undefined : position - 1) : position;
        checkPrinted([entry.word], ctx, report, vocabulary, question_index);
        const problems = examSentenceIssues(entry.answer, entry.word.zh);
        if (problems.length > 0) {
          report({ kind: 'sentence_invalid', question_index, detail: `${entry.answer}: ${problems.join(', ')}` });
        }
        vocabulary(entry.answer, report, question_index);
      });
      break;
    }
  }

  return issues;
}

function answersOf(group: ExamGroup): number[] {
  return group.kind === 'handwrite' || group.kind === 'sentence' ? [] : group.items.map(item => item.answer);
}

const hasSharedStimulus = (group: ExamGroup) =>
  (group.kind === 'audio_choice' && Boolean(group.audio)) || (group.kind === 'passage_choice' && Boolean(group.passage));

export function validateExamForm(form: ExamForm, ctx: ExamValidationContext): ExamIssue[] {
  const issues: ExamIssue[] = form.groups.flatMap(group =>
    validateExamGroup(group, ctx, form.level).map(issue => ({ ...issue, group: group.slug })),
  );

  if (form.level !== ctx.structure.hsk_level) {
    issues.push({
      kind: 'structure_level_mismatch',
      detail: `forma HSK ${form.level}, estructura HSK ${ctx.structure.hsk_level}`,
    });
  }

  const parts = examPartCodes(ctx.structure);
  for (const group of form.groups.filter(entry => !parts.includes(entry.part))) {
    issues.push({ kind: 'wrong_count', group: group.slug, detail: `${group.part}: parte que no existe en HSK ${ctx.structure.hsk_level}` });
  }

  for (const part of parts) {
    const expected = examPartStructure(ctx.structure, part);
    const groups = form.groups.filter(group => group.part === part);
    const questions = groups.reduce((count, group) => count + group.items.length, 0);
    if (questions !== expected.question_count) {
      issues.push({ kind: 'wrong_count', detail: `${part}: ${questions} preguntas, la estructura pide ${expected.question_count}` });
    }
    // Opciones compartidas (imágenes, bancos): un grupo por forma de la estructura.
    const sharedOptions = expected.group_shapes.some(shape => shape.questions > 1 && !shape.shared_stimulus);
    if (sharedOptions && groups.length !== expected.group_shapes.length) {
      issues.push({ kind: 'wrong_count', detail: `${part}: ${groups.length} grupos, la estructura pide ${expected.group_shapes.length}` });
    }
    // Texto compartido: tantos grupos como formas `shared_stimulus`, con sus preguntas.
    const wanted = expected.group_shapes.filter(shape => shape.shared_stimulus).map(shape => shape.questions).sort();
    const have = groups.filter(hasSharedStimulus).map(group => group.items.length).sort();
    if (wanted.join(',') !== have.join(',')) {
      issues.push({
        kind: 'shared_stimulus_invalid',
        detail: `${part}: textos compartidos de [${have.join(', ')}] preguntas, la estructura pide [${wanted.join(', ')}]`,
      });
    }

    if (ABC_KINDS.includes(expected.kind)) {
      const answers = groups.flatMap(answersOf);
      for (const letter of [0, 1, 2]) {
        const share = answers.filter(answer => answer === letter).length / Math.max(answers.length, 1);
        if (share > MAX_LETTER_SHARE) {
          issues.push({
            kind: 'answers_unbalanced',
            group: groups.map(group => group.slug).join(','),
            detail: `${part}: ${'ABC'[letter]} en el ${Math.round(share * 100)} %`,
          });
        }
      }
    }
  }

  return issues;
}
