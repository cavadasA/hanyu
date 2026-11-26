import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { examPartKind, type ExamForm, type ExamGroup, type ExamLine, type ExamStructure, type Printed } from './types.ts';
import { validateExamForm, validateExamGroup, type ExamValidationContext } from './validate.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const structureOf = (level: number) => JSON.parse(
  readFileSync(resolve(root, `server/db/seeds/exam/hsk${level}/structure.json`), 'utf8'),
) as ExamStructure;
const structure = structureOf(2);

const WORDS_1_2 = [
  '我', '你', '他', '她', '是', '好', '吗', '呢', '的', '了', '不', '很', '在', '去', '喝', '茶',
  '学生', '老师', '你好', '写字', '说话', '时间', '妈妈', '吃饭', '什么', '这', '那', '哪儿',
  '水', '想', '有', '没有', '家', '朋友', '学校', '今天', '明天', '一', '个', '书', '看',
];

const ctx: ExamValidationContext = {
  dictionary: [
    ...WORDS_1_2.map(hanzi => ({ hanzi, hsk_level: 1 })),
    { hanzi: '经验', hsk_level: 3 },
  ],
  handwriting: new Set(['学', '好', '你', '我', '是', '水', '茶', '有', '家', '书']),
  decomposition: {
    你: { decomposition: '⿰亻尔', matches: [[0], [0], [1], [1], [1], [1], [1]] },
    字: { decomposition: '⿱宀子', matches: [[0], [0], [0], [1], [1], [1]] },
    说: { decomposition: '⿰讠兑', matches: [[0], [0], [1], [1], [1], [1], [1], [1], [1]] },
    时: { decomposition: '⿰日寸', matches: [[0], [0], [0], [0], [1], [1], [1]] },
    妈: { decomposition: '⿰女马', matches: [[0], [0], [0], [1], [1], [1]] },
    吃: { decomposition: '⿰口乞', matches: [[0], [0], [0], [1], [1], [1]] },
    学: { decomposition: '⿱⺍冖子', matches: [[0], [0], [0], [1], [1], [2], [2], [2]] },
    朋: { decomposition: '⿰月月', matches: [[0], [0], [0], [0], [1], [1], [1], [1]] },
  },
  structure,
  images: new Set(Array.from({ length: 40 }, (_, index) => `img-${index}`)),
};

const p = (zh: string, pinyin = 'pīnyīn'): Printed => ({ zh, pinyin });
const line = (zh: string, speaker: 'F' | 'M' = 'F'): ExamLine => ({ zh, pinyin: 'pīnyīn', speaker });
const images = (from: number, count: number) => Array.from({ length: count }, (_, index) => `img-${from + index}`);

/** Los grupos llevan el tipo de su parte, como hace el cargador (scripts/lib/exam.js). */
const withKinds = (groups: Array<Record<string, unknown> & { slug: string; part: string }>, from = structure) =>
  groups.map(entry => ({ ...entry, kind: examPartKind(from, entry.part) })) as unknown as Array<ExamGroup & { slug: string }>;

function formA(): ExamForm {
  const groups = withKinds([
    {
      slug: 'a-l1',
      part: 'L1',
      items: ([0, 1, 2, 0, 1] as const).map((answer, index) => ({
        audio: [line('我是学生。')],
        images: images(index * 3, 3) as [string, string, string],
        answer,
      })),
    },
    {
      slug: 'a-l2-1',
      part: 'L2',
      images: images(15, 6),
      example: { stimulus: [line('你喝茶吗？', 'M'), line('我不喝茶。')], answer: 0 },
      items: [1, 2, 3, 4, 5].map(answer => ({ audio: [line('你去哪儿？', 'M'), line('我去学校。')], answer })),
    },
    {
      slug: 'a-l2-2',
      part: 'L2',
      images: images(21, 5),
      items: [0, 1, 2, 3, 4].map(answer => ({ audio: [line('他是老师吗？', 'M'), line('是。')], answer })),
    },
    {
      slug: 'a-l3',
      part: 'L3',
      items: ([0, 1, 2, 0, 1, 2, 0, 1, 2, 1] as const).map(answer => ({
        audio: [line('你明天去学校吗？', 'M'), line('不去，我在家。')],
        question: line('她明天在哪儿？', 'M'),
        options: [p('家'), p('学校'), p('朋友家')],
        answer,
      })),
    },
    {
      slug: 'a-r1',
      part: 'R1',
      images: images(26, 6),
      example: { stimulus: p('我在看书。'), answer: 0 },
      items: [1, 2, 3, 4, 5].map(answer => ({ text: p('她想喝水。'), answer })),
    },
    {
      slug: 'a-r2',
      part: 'R2',
      bank: [p('茶'), p('书'), p('水'), p('学校'), p('朋友'), p('老师')],
      example: { text: p('我想喝（ ）。'), answer: 0 },
      items: [1, 2, 3, 4, 5].map(answer => ({ text: p('这是我的（ ）。'), answer })),
    },
    {
      slug: 'a-r3-1',
      part: 'R3',
      bank: [p('我很好。'), p('不是。'), p('在家。'), p('没有。'), p('好的。'), p('明天。')],
      example: { text: p('你好吗？'), answer: 0 },
      items: [1, 2, 3, 4, 5].map(answer => ({ text: p('他是老师吗？'), answer })),
    },
    {
      slug: 'a-r3-2',
      part: 'R3',
      bank: [p('有。'), p('很好。'), p('在学校。'), p('是我。'), p('不想。')],
      items: [0, 1, 2, 3, 4].map(answer => ({ text: p('你有书吗？'), answer })),
    },
    {
      slug: 'a-r4',
      part: 'R4',
      items: ([0, 1, 2, 0, 1] as const).map(answer => ({
        passage: p('今天我不去学校，我在家看书。'),
        question: p('★ 他今天：'),
        options: [p('在家'), p('去学校'), p('喝茶')],
        answer,
      })),
    },
    {
      slug: 'a-w1',
      part: 'W1',
      bank: ['亻', '子', '讠', '日', '女', '口'],
      example: { word: p('你好'), target_index: 0, answer: 0 },
      items: [
        { word: p('写字'), target_index: 1, answer: 1 },
        { word: p('说话'), target_index: 0, answer: 2 },
        { word: p('时间'), target_index: 0, answer: 3 },
        { word: p('妈妈'), target_index: 0, answer: 4 },
        { word: p('吃饭'), target_index: 0, answer: 5 },
      ],
    },
    {
      slug: 'a-w2',
      part: 'W2',
      items: [
        { sentence: p('我是（ ）生。'), answer: '学' },
        { sentence: p('你（ ）吗？'), answer: '好' },
        { sentence: p('我想喝（ ）。'), answer: '水' },
        { sentence: p('我（ ）一个朋友。'), answer: '有' },
        { sentence: p('这是我的（ ）。'), answer: '书' },
      ],
    },
  ]);
  return { code: 'A', level: 2, groups };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const group = (form: ExamForm, part: string, index = 0): any => form.groups.filter(entry => entry.part === part)[index];
const kinds = (issues: Array<{ kind: string }>) => issues.map(issue => issue.kind);

describe('validateExamGroup', () => {
  it('L1 con 2 imágenes en una pregunta → wrong_count', () => {
    const l1 = group(formA(), 'L1');
    (l1.items[0] as { images: string[] }).images = ['img-0', 'img-1'];
    expect(kinds(validateExamGroup(l1, ctx, 2))).toContain('wrong_count');
  });

  it('grupo 1 de L2 con 5 imágenes cuando group_shapes pide 6 → wrong_count', () => {
    const l2 = group(formA(), 'L2', 0);
    l2.images = l2.images.slice(0, 5);
    expect(kinds(validateExamGroup(l2, ctx, 2))).toContain('wrong_count');
  });

  it('R2 con dos frases que responden con la palabra 3 → answer_reused', () => {
    const r2 = group(formA(), 'R2');
    r2.items[0].answer = 3;
    expect(validateExamGroup(r2, ctx, 2)).toContainEqual(
      expect.objectContaining({ kind: 'answer_reused', question_index: 2 }),
    );
  });

  it('R2 sin （ ） → blank_missing', () => {
    const r2 = group(formA(), 'R2');
    r2.items[1].text = p('这是我的书。');
    expect(validateExamGroup(r2, ctx, 2)).toContainEqual(
      expect.objectContaining({ kind: 'blank_missing', question_index: 1 }),
    );
  });

  it('L3 con una palabra HSK 3 → word_above_level', () => {
    const l3 = group(formA(), 'L3');
    l3.items[4].audio = [line('你有经验吗？', 'M'), line('没有。')];
    expect(validateExamGroup(l3, ctx, 2)).toContainEqual(
      expect.objectContaining({ kind: 'word_above_level', question_index: 4, detail: '经验 (HSK 3)' }),
    );
  });

  it('la misma palabra HSK 3 en un grupo de una forma HSK 3 → sin word_above_level', () => {
    const l3 = group(formA(), 'L3');
    l3.items[4].audio = [line('你有经验吗？', 'M'), line('没有。')];
    expect(kinds(validateExamGroup(l3, ctx, 3))).not.toContain('word_above_level');
  });

  it('W1 con 学 y componente 日 → component_not_in_character', () => {
    const w1 = group(formA(), 'W1');
    w1.items[0] = { word: p('学生'), target_index: 0, answer: 3 };
    expect(validateExamGroup(w1, ctx, 2)).toContainEqual(
      expect.objectContaining({ kind: 'component_not_in_character', question_index: 0 }),
    );
  });

  it('W1 cuyo componente aparece dos veces en el carácter → component_ambiguous', () => {
    const w1 = group(formA(), 'W1');
    w1.bank[4] = '月';
    w1.items[3] = { word: p('朋友'), target_index: 0, answer: 4 };
    const dictionary = [...ctx.dictionary, { hanzi: '朋友', hsk_level: 1 }];
    expect(validateExamGroup(w1, { ...ctx, dictionary }, 2)).toContainEqual(
      expect.objectContaining({ kind: 'component_ambiguous', question_index: 3 }),
    );
  });

  it("W2 con answer: '学习' → handwrite_not_single", () => {
    const w2 = group(formA(), 'W2');
    w2.items[0].answer = '学习';
    expect(kinds(validateExamGroup(w2, ctx, 2))).toContain('handwrite_not_single');
  });

  it('W2 con un carácter fuera de handwriting → handwrite_not_allowed', () => {
    const w2 = group(formA(), 'W2');
    w2.items[2] = { sentence: p('我们（ ）茶。'), answer: '喝' };
    expect(validateExamGroup(w2, ctx, 2)).toContainEqual(
      expect.objectContaining({ kind: 'handwrite_not_allowed', question_index: 2, detail: '喝' }),
    );
  });

  it('texto impreso sin pinyin → missing_pinyin', () => {
    const r4 = group(formA(), 'R4');
    r4.items[0].options[1] = p('去学校', ' ');
    expect(kinds(validateExamGroup(r4, ctx, 2))).toContain('missing_pinyin');
  });

  it('imagen sin manifiesto → image_unknown', () => {
    const r1 = group(formA(), 'R1');
    r1.images[2] = 'img-999';
    expect(validateExamGroup(r1, ctx, 2)).toContainEqual(
      expect.objectContaining({ kind: 'image_unknown', detail: 'img-999' }),
    );
  });

  it('el ejemplo de L1 también se valida: imagen sin manifiesto → image_unknown', () => {
    const l1 = group(formA(), 'L1');
    l1.example = { audio: [line('我是老师。')], images: ['img-0', 'img-1', 'img-998'], answer: 0 };
    expect(validateExamGroup(l1, ctx, 2)).toContainEqual(
      expect.objectContaining({ kind: 'image_unknown', detail: 'img-998' }),
    );
  });

  it('el ejemplo de L3 también se valida: palabra HSK 3 → word_above_level sin question_index', () => {
    const l3 = group(formA(), 'L3');
    l3.example = {
      audio: [line('你有经验吗？', 'M'), line('有。')],
      question: line('她有什么？', 'M'),
      options: [p('书'), p('茶'), p('水')],
      answer: 0,
    };
    const issue = validateExamGroup(l3, ctx, 2).find(entry => entry.kind === 'word_above_level');
    expect(issue).toEqual({ kind: 'word_above_level', detail: '经验 (HSK 3)' });
  });

  it('respuesta fuera del banco → answer_out_of_range', () => {
    const r3 = group(formA(), 'R3', 1);
    r3.items[4].answer = 5;
    expect(kinds(validateExamGroup(r3, ctx, 2))).toContain('answer_out_of_range');
  });
});

describe('validateExamForm', () => {
  it('forma con 4 de 5 respuestas A en R4 → answers_unbalanced', () => {
    const form = formA();
    const r4 = group(form, 'R4');
    ([0, 0, 0, 0, 1] as const).forEach((answer, index) => {
      r4.items[index].answer = answer;
    });
    expect(validateExamForm(form, ctx)).toContainEqual(
      expect.objectContaining({ kind: 'answers_unbalanced', group: 'a-r4' }),
    );
  });

  it('forma a la que le falta una pregunta de L3 → wrong_count', () => {
    const form = formA();
    group(form, 'L3').items.pop();
    expect(kinds(validateExamForm(form, ctx))).toContain('wrong_count');
  });

  it('forma A completa → []', () => {
    expect(validateExamForm(formA(), ctx)).toEqual([]);
  });

  it('forma HSK 3 validada con la estructura del HSK 2 → structure_level_mismatch', () => {
    const form = { ...formA(), level: 3 };
    expect(validateExamForm(form, ctx)).toContainEqual({
      kind: 'structure_level_mismatch',
      detail: 'forma HSK 3, estructura HSK 2',
    });
  });
});

describe('tipos de parte en otros niveles', () => {
  const ctx1: ExamValidationContext = { ...ctx, structure: structureOf(1) };
  const ctx3: ExamValidationContext = { ...ctx, structure: structureOf(3) };
  const z = (zh: string): Printed => ({ zh });
  const zl = (zh: string, speaker: 'F' | 'M' = 'F'): ExamLine => ({ zh, speaker });
  const abc = [z('家'), z('学校'), z('朋友家')] as [Printed, Printed, Printed];

  it('un grupo con un tipo distinto del de su parte → kind_mismatch', () => {
    const l1 = { ...group(formA(), 'L1'), kind: 'image_match' };
    expect(validateExamGroup(l1, ctx, 2)).toEqual([
      { kind: 'kind_mismatch', detail: 'L1 es image_triple, el grupo es image_match' },
    ]);
  });

  it('una parte que el nivel no tiene → kind_mismatch', () => {
    const w1 = group(formA(), 'W1');
    expect(kinds(validateExamGroup(w1, ctx1, 1))).toEqual(['kind_mismatch']);
  });

  it('HSK 1 L2: la pregunta es el audio; sin pregunta aparte no hay issues, con ella → question_invalid', () => {
    const l2 = {
      slug: 'l2', part: 'L2', kind: 'audio_choice',
      items: [{ audio: [line('你去哪儿？', 'M')], options: [p('学校'), p('家'), p('朋友家')], answer: 0 }],
    } as unknown as ExamGroup;
    expect(validateExamGroup(l2, ctx1, 1)).toEqual([]);
    const withQuestion = { ...l2, items: [{ ...(l2 as any).items[0], question: line('他去哪儿？') }] } as unknown as ExamGroup;
    expect(kinds(validateExamGroup(withQuestion, ctx1, 1))).toEqual(['question_invalid']);
  });

  it('HSK 2 L3 sin pregunta en audio → question_invalid', () => {
    const l3 = group(formA(), 'L3');
    delete l3.items[0].question;
    expect(validateExamGroup(l3, ctx, 2)).toContainEqual(
      { kind: 'question_invalid', question_index: 0, detail: 'falta la pregunta en audio' },
    );
  });

  it('HSK 3 no imprime pinyin: un texto con pinyin → pinyin_not_printed', () => {
    const r3 = {
      slug: 'r3', part: 'R3', kind: 'passage_choice',
      items: [{ passage: p('我在家看书。'), question: z('★ 他在：'), options: abc, answer: 0 }],
    } as unknown as ExamGroup;
    expect(validateExamGroup(r3, ctx3, 3)).toEqual([{ kind: 'pinyin_not_printed', question_index: 0, detail: '我在家看书。' }]);
  });

  it('HSK 3 书写 1 sin el pinyin del hueco → missing_pinyin; con él, sin issues', () => {
    const w1 = { slug: 'w1', part: 'W1', kind: 'handwrite', items: [{ sentence: z('我是（ ）生。'), answer: '学' }] } as unknown as ExamGroup;
    expect(kinds(validateExamGroup(w1, ctx3, 3))).toEqual(['missing_pinyin']);
    const ok = { ...w1, items: [{ sentence: z('我是（ ）生。'), blank_pinyin: 'xué', answer: '学' }] } as unknown as ExamGroup;
    expect(validateExamGroup(ok, ctx3, 3)).toEqual([]);
  });

  it('texto compartido y texto propio a la vez → shared_stimulus_invalid', () => {
    const r3 = {
      slug: 'r3', part: 'R3', kind: 'passage_choice', passage: z('我在家看书。'),
      items: [
        { question: z('★ 他在：'), options: abc, answer: 0 },
        { passage: z('我在家看书。'), question: z('★ 他在：'), options: abc, answer: 1 },
      ],
    } as unknown as ExamGroup;
    expect(validateExamGroup(r3, ctx3, 3)).toEqual([
      { kind: 'shared_stimulus_invalid', question_index: 1, detail: 'texto propio en un grupo de texto compartido' },
    ]);
  });

  it('texto compartido en una parte que no lo tiene → shared_stimulus_invalid', () => {
    const r4 = {
      slug: 'r4', part: 'R4', kind: 'passage_choice', passage: p('我在家看书。'),
      items: [{ question: p('★ 他在：'), options: [p('家'), p('学校'), p('朋友家')], answer: 0 }],
    } as unknown as ExamGroup;
    expect(kinds(validateExamGroup(r4, ctx1, 1))).toContain('shared_stimulus_invalid');
  });

  it('HSK 3 L3 con texto compartido: el audio de grupo y cada pregunta, sin audio propio', () => {
    const shared = {
      slug: 'l3', part: 'L3', kind: 'audio_choice', audio: [zl('我明天去学校。')],
      items: [
        { question: zl('他明天去哪儿？', 'M'), options: abc, answer: 1 },
        { question: zl('他什么时候去学校？', 'M'), options: [z('今天'), z('明天'), z('朋友家')], answer: 1 },
      ],
    } as unknown as ExamGroup;
    expect(kinds(validateExamGroup(shared, ctx3, 3)).filter(kind => kind !== 'unknown_vocabulary')).toEqual([]);
  });

  it('造句 con una referencia que no cumple la regla → sentence_invalid', () => {
    const w2 = {
      slug: 'w2', part: 'W2', kind: 'sentence',
      items: [{ word: z('朋友'), answer: '我有一个朋友。' }, { word: z('学校'), answer: '我明天去学校' }],
    } as unknown as ExamGroup;
    expect(validateExamGroup(w2, ctx3, 3)).toEqual([
      { kind: 'sentence_invalid', question_index: 1, detail: '我明天去学校: no_final_punctuation' },
    ]);
  });

  it('una forma de HSK 3 con un solo texto compartido en R3 → shared_stimulus_invalid', () => {
    const r3 = (slug: string, passage: boolean, count: number) => ({
      slug, part: 'R3', kind: 'passage_choice', ...(passage ? { passage: z('我在家看书。') } : {}),
      items: Array.from({ length: count }, (_, index) => ({
        ...(passage ? {} : { passage: z('我在家看书。') }), question: z('★ 他在：'), options: abc, answer: index % 3,
      })),
    });
    const form = { code: 'A', level: 3, groups: [r3('r3-1', false, 6), r3('r3-2', true, 4)] } as unknown as ExamForm;
    expect(validateExamForm(form, ctx3)).toContainEqual({
      kind: 'shared_stimulus_invalid',
      detail: 'R3: textos compartidos de [4] preguntas, la estructura pide [2, 2]',
    });
  });
});
