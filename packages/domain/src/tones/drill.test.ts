import { describe, expect, it } from 'vitest';
import {
  buildToneSession,
  drillTones,
  gradeTones,
  summarizeToneSession,
  toneMarks,
  type ToneWord,
} from './drill';

function word(hanzi: string, pinyin: string, meaning = ''): ToneWord {
  return { id: hanzi, hanzi, pinyin, meaning };
}

/** Pseudoaleatorio determinista para las pruebas. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

describe('toneMarks', () => {
  it('lee los tonos de las marcas, en orden', () => {
    expect(toneMarks('mā')).toEqual([1]);
    expect(toneMarks('nǐhǎo')).toEqual([3, 3]);
    expect(toneMarks('diànzǐshū')).toEqual([4, 3, 1]);
    expect(toneMarks('lǜ')).toEqual([4]);
  });

  it('una sílaba neutra no tiene marca', () => {
    expect(toneMarks('bàba')).toEqual([4]);
    expect(toneMarks('ne')).toEqual([]);
  });
});

describe('drillTones', () => {
  it('da los tonos de palabras de una y dos sílabas con todos los tonos marcados', () => {
    expect(drillTones(word('茶', 'chá'))).toEqual([2]);
    expect(drillTones(word('地图', 'dìtú'))).toEqual([4, 2]);
  });

  it('descarta las palabras con tono neutro', () => {
    expect(drillTones(word('爸爸', 'bàba'))).toBeNull();
    expect(drillTones(word('呢', 'ne'))).toBeNull();
  });

  it('descarta dos terceros tonos seguidos, porque se pronuncian 2-3', () => {
    expect(drillTones(word('你好', 'nǐhǎo'))).toBeNull();
  });

  it('descarta 一 y 不, que cambian de tono según lo que sigue', () => {
    expect(drillTones(word('一起', 'yīqǐ'))).toBeNull();
    expect(drillTones(word('不对', 'bùduì'))).toBeNull();
  });

  it('descarta los caracteres sueltos con varias lecturas', () => {
    expect(drillTones(word('还', 'hái'))).toBeNull();
    expect(drillTones(word('长', 'cháng'))).toBeNull();
  });

  it('descarta palabras de tres o más sílabas y las que no son sólo caracteres', () => {
    expect(drillTones(word('电子书', 'diànzǐshū'))).toBeNull();
    expect(drillTones(word('T恤', 'Txù'))).toBeNull();
  });
});

describe('buildToneSession', () => {
  const pool = [
    word('茶', 'chá'), word('猫', 'māo'), word('狗', 'gǒu'), word('肉', 'ròu'), word('书', 'shū'),
    word('米', 'mǐ'), word('地图', 'dìtú'), word('飞机', 'fēijī'), word('电视', 'diànshì'),
    word('学生', 'xuéshēng'), word('中国', 'zhōngguó'), word('老师', 'lǎoshī'), word('喜欢', 'xǐhuan'),
    word('你好', 'nǐhǎo'), word('爸爸', 'bàba'), word('茶', 'chá'),
  ];

  it('elige palabras válidas sin repetir caracteres', () => {
    const session = buildToneSession(pool, { size: 10, random: seeded(7) });
    const hanzi = session.map((item) => item.hanzi);
    expect(new Set(hanzi).size).toBe(hanzi.length);
    expect(hanzi).not.toContain('你好');
    expect(hanzi).not.toContain('爸爸');
    expect(hanzi).not.toContain('喜欢');
    for (const item of session) expect(item.tones.length).toBe(Array.from(item.hanzi).length);
  });

  it('empieza por sílabas sueltas y sigue con parejas', () => {
    const session = buildToneSession(pool, { size: 10, random: seeded(3) });
    expect(session).toHaveLength(10);
    const lengths = session.map((item) => item.tones.length);
    expect(lengths).toEqual([...lengths].sort((a, b) => a - b));
    expect(lengths.filter((n) => n === 1)).toHaveLength(4);
  });

  it('si faltan de un tipo, completa con el otro', () => {
    const onlySingles = [word('茶', 'chá'), word('猫', 'māo'), word('狗', 'gǒu')];
    expect(buildToneSession(onlySingles, { size: 10, random: seeded(1) })).toHaveLength(3);
  });

  it('con un tono de foco, mete todas las palabras que lo tienen y completa con el resto', () => {
    const session = buildToneSession(pool, { size: 10, random: seeded(5), focus: 3 });
    expect(session).toHaveLength(10);
    const hanzi = session.map((item) => item.hanzi);
    expect(hanzi).toEqual(expect.arrayContaining(['狗', '米', '老师']));
    const lengths = session.map((item) => item.tones.length);
    expect(lengths).toEqual([...lengths].sort((a, b) => a - b));
  });

  it('con foco, 6 de cada 10 llevan ese tono y el resto no, para que haya que distinguirlo', () => {
    // 12 parejas 4-4 y 12 sílabas de 2.º tono: de sobra de las dos clases.
    const fourth = Array.from({ length: 12 }, (_, i) => word(`肉${String.fromCharCode(0x4f00 + i)}`, 'ròuxià'));
    const second = Array.from({ length: 12 }, (_, i) => word(String.fromCharCode(0x5000 + i), 'chá'));
    for (const seed of [1, 2, 3, 4]) {
      const session = buildToneSession([...fourth, ...second], { size: 10, random: seeded(seed), focus: 4 });
      expect(session).toHaveLength(10);
      expect(session.filter((item) => item.tones.includes(4))).toHaveLength(6);
    }
  });

  it('con foco, el orden no delata el tono: las del foco no salen siempre primero', () => {
    const fourth = Array.from({ length: 8 }, (_, i) => word(String.fromCharCode(0x5100 + i), 'mà'));
    const second = Array.from({ length: 8 }, (_, i) => word(String.fromCharCode(0x5200 + i), 'chá'));
    const firstSixAllFocus = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) =>
      buildToneSession([...fourth, ...second], { size: 10, random: seeded(seed), focus: 4 })
        .slice(0, 6)
        .every((item) => item.tones[0] === 4),
    );
    expect(firstSixAllFocus.some((all) => !all)).toBe(true);
  });
});

describe('gradeTones', () => {
  it('compara sílaba a sílaba', () => {
    expect(gradeTones([4, 2], [4, 2])).toEqual({ correct: true, perSyllable: [true, true] });
    expect(gradeTones([4, 2], [4, 3])).toEqual({ correct: false, perSyllable: [true, false] });
  });
});

describe('summarizeToneSession', () => {
  it('cuenta aciertos, confusiones y el tono más flojo', () => {
    const summary = summarizeToneSession([
      { expected: [3], given: [2] },
      { expected: [3, 4], given: [2, 4] },
      { expected: [1], given: [1] },
      { expected: [2, 1], given: [2, 1] },
      { expected: [3], given: [3] },
    ]);

    expect(summary.correct).toBe(3);
    expect(summary.total).toBe(5);
    expect(summary.confusions[0]).toEqual({ heard: 3, chose: 2, count: 2 });
    expect(summary.byTone[3]).toEqual({ right: 1, total: 3 });
    expect(summary.weakest).toBe(3);
  });

  it('si dos tonos empatan en acierto, el más flojo es el que más se ha fallado', () => {
    const summary = summarizeToneSession([
      { expected: [3], given: [4] },
      { expected: [4], given: [3] },
      { expected: [4, 1], given: [3, 1] },
    ]);
    expect(summary.byTone[3]).toEqual({ right: 0, total: 1 });
    expect(summary.byTone[4]).toEqual({ right: 0, total: 2 });
    expect(summary.weakest).toBe(4);
  });

  it('sin fallos no hay tono más flojo', () => {
    const summary = summarizeToneSession([{ expected: [1], given: [1] }]);
    expect(summary.weakest).toBeNull();
    expect(summary.confusions).toEqual([]);
  });
});
