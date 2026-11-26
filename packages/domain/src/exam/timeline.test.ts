import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ExamGroup, ExamLine, ExamStructure, Printed } from './types.ts';
import { buildListeningTimeline, listeningClipKeys } from './timeline.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const structureOf = (level: number) => JSON.parse(
  readFileSync(resolve(root, `server/db/seeds/exam/hsk${level}/structure.json`), 'utf8'),
) as ExamStructure;
const structure = structureOf(2);

const line: ExamLine = { zh: '我是学生。', pinyin: 'wǒ shì xuésheng.', speaker: 'F' };
const p: Printed = { zh: '书', pinyin: 'shū' };
const three = ['a', 'b', 'c'] as [string, string, string];

const groups = [
  {
    part: 'L1',
    kind: 'image_triple',
    example: { audio: [line], images: three, answer: 0 },
    items: Array.from({ length: 5 }, () => ({ audio: [line], images: three, answer: 0 as const })),
  },
  {
    part: 'L2',
    kind: 'image_match',
    images: ['1', '2', '3', '4', '5', '6'],
    example: { stimulus: [line, line], answer: 0 },
    items: [1, 2, 3, 4, 5].map(answer => ({ audio: [line, line], answer })),
  },
  { part: 'L2', kind: 'image_match', images: ['1', '2', '3', '4', '5'], items: [0, 1, 2, 3, 4].map(answer => ({ audio: [line, line], answer })) },
  {
    part: 'L3',
    kind: 'audio_choice',
    example: { audio: [line, line], question: line, options: [p, p, p], answer: 0 },
    items: Array.from({ length: 10 }, () => ({ audio: [line, line], question: line, options: [p, p, p] as [Printed, Printed, Printed], answer: 0 as const })),
  },
  // Las partes de lectura no entran en la línea de tiempo.
  { part: 'R2', kind: 'bank_fill', bank: [p, p, p, p, p, p], items: [] },
] as ExamGroup[];

const allClips = (ms: number) => Object.fromEntries(listeningClipKeys(groups, structure).map(key => [key, ms]));

describe('buildListeningTimeline', () => {
  it('L1 con plays: 2 produce 2 entradas por pregunta con el mismo clip', () => {
    const timeline = buildListeningTimeline(groups, structure, allClips(3000));
    const third = timeline.filter(entry => entry.part === 'L1' && entry.kind === 'item' && entry.question_index === 2);
    expect(third.map(entry => entry.play)).toEqual([1, 2]);
    expect(new Set(third.map(entry => entry.clip))).toEqual(new Set(['L1-q03']));
  });

  it('la primera entrada de L2 es su instrucción', () => {
    const timeline = buildListeningTimeline(groups, structure, allClips(3000));
    expect(timeline.find(entry => entry.part === 'L2')).toMatchObject({ kind: 'instruction', clip: 'L2-instruction' });
  });

  it('las dos reproducciones de un ítem van separadas por la pausa medida, y el ítem siguiente tras la pausa larga', () => {
    const timeline = buildListeningTimeline(groups, structure, allClips(3000));
    const l1 = timeline.filter(entry => entry.part === 'L1' && entry.kind === 'item');
    expect(l1[1].at_ms - l1[0].at_ms).toBe(3000 + 2200);
    expect(l1[2].at_ms - l1[1].at_ms).toBe(3000 + 8300);
  });

  it('cubre las 25 preguntas en orden, el grupo 2 de L2 sigue numerando desde 6', () => {
    const timeline = buildListeningTimeline(groups, structure, allClips(3000));
    const items = timeline.filter(entry => entry.kind === 'item' && entry.play === 1);
    expect(items).toHaveLength(25);
    expect(items.filter(entry => entry.part === 'L2').map(entry => entry.clip)).toContain('L2-q06');
    const times = timeline.map(entry => entry.at_ms);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it('una forma que pasa de 18 minutos lanza', () => {
    expect(() => buildListeningTimeline(groups, structure, allClips(30000))).toThrow(/18 min/);
  });

  it('un clip sin duración lanza en vez de inventarla', () => {
    const clips = allClips(3000);
    delete clips['L3-q07'];
    expect(() => buildListeningTimeline(groups, structure, clips)).toThrow(/L3-q07/);
  });
});

describe('buildListeningTimeline en otros niveles', () => {
  const l = (zh: string): ExamLine => ({ zh, speaker: 'F' });
  const z = (zh: string): Printed => ({ zh });
  const abc = [z('一'), z('二'), z('三')] as [Printed, Printed, Printed];

  it('HSK 1: cuatro partes de 听力; L2 sin pregunta aparte y L4 con ella', () => {
    const hsk1 = structureOf(1);
    const single = (part: string, question: boolean) => ({
      part, kind: 'audio_choice',
      items: Array.from({ length: 5 }, (_, index) => ({ audio: [l('你好。')], ...(question ? { question: l('什么？') } : {}), options: abc, answer: index % 3 })),
    });
    const hsk1Groups = [
      { part: 'L1', kind: 'image_triple', items: Array.from({ length: 5 }, () => ({ audio: [l('书。')], images: three, answer: 0 })) },
      single('L2', false),
      { part: 'L3', kind: 'image_match', images: ['1', '2', '3', '4', '5', '6'], example: { stimulus: [l('你好。')], answer: 2 }, items: [0, 1, 3, 4, 5].map(answer => ({ audio: [l('好。')], answer })) },
      single('L4', true),
    ] as ExamGroup[];
    const keys = listeningClipKeys(hsk1Groups, hsk1);
    expect(keys).toContain('L4-q05');
    expect(keys).toContain('L3-example');
    const timeline = buildListeningTimeline(hsk1Groups, hsk1, Object.fromEntries(keys.map(key => [key, 2000])));
    const l4 = timeline.filter(entry => entry.part === 'L4' && entry.kind === 'item');
    expect(l4).toHaveLength(10);
    expect(l4[2].at_ms - l4[1].at_ms).toBe(2000 + 15400);
  });

  it('HSK 3: el grupo 2 de L1 tiene su aviso, y el texto compartido de L3 suena dos veces con sus dos preguntas', () => {
    const hsk3 = structureOf(3);
    const hsk3Groups = [
      { part: 'L1', kind: 'image_match', images: ['1', '2', '3', '4', '5', '6'], example: { stimulus: [l('好。')], answer: 0 }, items: [1, 2, 3, 4, 5].map(answer => ({ audio: [l('好。')], answer })) },
      { part: 'L1', kind: 'image_match', images: ['1', '2', '3', '4', '5'], items: [0, 1, 2, 3, 4].map(answer => ({ audio: [l('好。')], answer })) },
      { part: 'L2', kind: 'audio_choice', items: Array.from({ length: 10 }, (_, index) => ({ audio: [l('好。')], question: l('什么？'), options: abc, answer: index % 3 })) },
      { part: 'L3', kind: 'audio_choice', items: Array.from({ length: 8 }, (_, index) => ({ audio: [l('好。')], question: l('什么？'), options: abc, answer: index % 3 })) },
      { part: 'L3', kind: 'audio_choice', audio: [l('我们去学校。')], items: [0, 1].map(answer => ({ question: l('什么？'), options: abc, answer })) },
    ] as ExamGroup[];
    const keys = listeningClipKeys(hsk3Groups, hsk3);
    expect(keys.slice(keys.indexOf('L1-q05') + 1, keys.indexOf('L1-q06') + 1)).toEqual(['L1-start-2', 'L1-q06']);
    expect(keys.slice(keys.indexOf('L3-q08') + 1, keys.indexOf('closing'))).toEqual(['L3-shared-1', 'L3-s1', 'L3-q09', 'L3-q10']);

    const timeline = buildListeningTimeline(hsk3Groups, hsk3, Object.fromEntries(keys.map(key => [key, 2000])));
    const block = timeline.filter(entry => ['L3-s1', 'L3-q09', 'L3-q10'].includes(entry.clip));
    expect(block.map(entry => [entry.clip, entry.question_index, entry.play])).toEqual([
      ['L3-s1', 8, 1], ['L3-q09', 8, 1], ['L3-q10', 9, 1],
      ['L3-s1', 8, 2], ['L3-q09', 8, 2], ['L3-q10', 9, 2],
    ]);
    expect(block[1].at_ms - block[0].at_ms).toBe(2000 + 2100);
    expect(block[2].at_ms - block[1].at_ms).toBe(2000 + 12200);
    expect(timeline.find(entry => entry.clip === 'L3-shared-1')).toMatchObject({ kind: 'instruction', question_index: -1 });
  });
});
