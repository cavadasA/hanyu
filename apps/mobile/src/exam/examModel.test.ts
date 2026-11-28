import { activeEntryAt, examDefaultLevel, examPhases, parseExamLevel, listeningEndMs, mediaUrls, phaseMinutes, questionNumbers } from './examModel';

// Lo que entrega get_exam_form de la estructura de cada nivel (minutos por sección).
const served = (level: number) => {
  const structure = require(`../../../../server/db/seeds/exam/hsk${level}/structure.json`);
  return {
    total_minutes: structure.total_minutes,
    answer_sheet_minutes: structure.answer_sheet_minutes,
    sections: structure.sections.map((section: any) => ({ code: section.code, title: section.title, minutes: section.minutes })),
  };
};

const form: any = {
  level: 2,
  code: 'A',
  content: {
    groups: [
      { slug: 'a-l1', part: 'L1', items: [{}, {}] },
      { slug: 'a-r2', part: 'R2', bank: [], items: [{}, {}, {}] },
      { slug: 'a-w2', part: 'W2', items: [{}] },
    ],
  },
  timeline: [
    { at_ms: 0, kind: 'instruction', part: 'L1', question_index: -1, clip: 'opening', play: 1 },
    { at_ms: 5000, kind: 'item', part: 'L1', question_index: 0, clip: 'L1-q01', play: 1 },
    { at_ms: 9000, kind: 'item', part: 'L1', question_index: 1, clip: 'L1-q02', play: 1 },
  ],
  media: {
    audio: {
      opening: { url: 'https://x/a.m4a', duration_ms: 4000 },
      'L1-q01': { url: 'https://x/b.m4a', duration_ms: 3000 },
      'L1-q02': { url: 'https://x/c.m4a', duration_ms: 2500 },
    },
    images: { i1: { url: 'https://x/i1.webp' } },
    characters: {},
  },
};

describe('examModel', () => {
  it('numera las preguntas de la forma en orden, como en la hoja de respuestas', () => {
    expect(questionNumbers(form)).toEqual({ 'a-l1:0': 1, 'a-l1:1': 2, 'a-r2:0': 3, 'a-r2:1': 4, 'a-r2:2': 5, 'a-w2:0': 6 });
  });

  it('la entrada activa de 听力 la decide el reloj', () => {
    expect(activeEntryAt(form.timeline, 0)).toBe(0);
    expect(activeEntryAt(form.timeline, 4999)).toBe(0);
    expect(activeEntryAt(form.timeline, 9000)).toBe(2);
    expect(activeEntryAt(form.timeline, -1)).toBe(-1);
  });

  it('听力 acaba cuando termina el último clip', () => {
    expect(listeningEndMs(form)).toBe(11500);
  });

  it('descarga cada medio una vez: audio e imágenes', () => {
    expect(mediaUrls(form).sort()).toEqual(['https://x/a.m4a', 'https://x/b.m4a', 'https://x/c.m4a', 'https://x/i1.webp']);
  });

  it('las fases salen de la estructura del nivel: HSK 1 no tiene 书写', () => {
    expect(examPhases(served(2))).toEqual(['listening', 'answer_sheet', 'reading', 'writing']);
    expect(examPhases(served(1))).toEqual(['listening', 'answer_sheet', 'reading']);
    expect(examPhases(served(3))).toEqual(['listening', 'answer_sheet', 'reading', 'writing']);
  });

  it('los minutos de cada fase son los de su nivel; la hoja de respuestas dura 5 en HSK 3', () => {
    expect(phaseMinutes(served(2), 'answer_sheet')).toBe(3);
    expect(phaseMinutes(served(2), 'reading')).toBe(25);
    expect(phaseMinutes(served(2), 'writing')).toBe(10);
    expect(phaseMinutes(served(1), 'reading')).toBe(20);
    expect(phaseMinutes(served(3), 'answer_sheet')).toBe(5);
    expect(phaseMinutes(served(3), 'writing')).toBe(20);
  });

  it('el nivel por defecto es el del examen que se prepara, o el actual', () => {
    const offered = [1, 2, 3];
    expect(examDefaultLevel({ goal: 'exam', exam_level: 3, current_level: 1 }, offered)).toBe(3);
    expect(examDefaultLevel({ goal: 'learn', exam_level: null, current_level: 2 }, offered)).toBe(2);
    expect(examDefaultLevel({ goal: 'exam', exam_level: null, current_level: 2 }, offered)).toBe(2);
    expect(examDefaultLevel(null, offered)).toBe(1);
    expect(examDefaultLevel({ current_level: 4 }, offered)).toBe(1);
  });

  it('con un simulacro a medias, abre en su nivel aunque el examen sea de otro', () => {
    const offered = [1, 2, 3];
    const settings = { goal: 'exam', exam_level: 3, current_level: 1 };
    expect(examDefaultLevel(settings, offered, { level: 1 })).toBe(1);
    expect(examDefaultLevel(settings, offered, null)).toBe(3);
    expect(examDefaultLevel(settings, offered, { level: 4 })).toBe(3);
  });

  it('el nivel de la ruta solo vale si es uno ofrecido', () => {
    expect(parseExamLevel('3', [1, 2, 3])).toBe(3);
    expect(parseExamLevel(['1'], [1, 2, 3])).toBe(1);
    expect(parseExamLevel('7', [1, 2, 3])).toBeNull();
    expect(parseExamLevel(undefined, [1, 2, 3])).toBeNull();
  });
});
