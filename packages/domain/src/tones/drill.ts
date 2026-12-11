/**
 * Entrenador de tonos: oír una palabra y decir sus tonos.
 *
 * El audio es la voz del sistema (zh-CN), que pronuncia la palabra como se dice de
 * verdad. Por eso sólo entran palabras cuyo tono de diccionario es el que suena:
 * - todas las sílabas con tono marcado (nada de tono neutro);
 * - sin dos terceros tonos seguidos (你好 suena ní hǎo);
 * - sin 一 ni 不, que cambian de tono según lo que sigue;
 * - sin caracteres sueltos con varias lecturas (还 hái/huán), que la voz puede leer
 *   de la otra forma.
 * Una o dos sílabas: los tonos sueltos y las parejas de tonos, que es como se entrena.
 */

export type Tone = 1 | 2 | 3 | 4;

export const TONES: readonly Tone[] = [1, 2, 3, 4];

export interface ToneWord {
  id: string | number;
  hanzi: string;
  pinyin: string;
  meaning: string;
}

export interface ToneItem extends ToneWord {
  tones: Tone[];
}

const MARKS: Record<string, Tone> = {
  '̄': 1, // ā
  '́': 2, // á
  '̌': 3, // ǎ
  '̀': 4, // à
};

const HAN = /^\p{Script=Han}+$/u;
const SANDHI_CHARACTERS = new Set(['一', '不']);

/** Caracteres de HSK 1–3 con más de una lectura habitual: sueltos, la voz puede elegir la otra. */
const POLYPHONES = new Set(
  Array.from(
    '还了着得地的都长行重只好为要少觉便乐教数种中和看相空差当发干调假间将角结背正应分冲处传倒难占量省降假露系没参曾朝弹度更号几兴累片卡强切舍似听晕转钻',
  ),
);

/** Tonos de un pinyin con marcas, en orden. Una sílaba neutra no aporta ninguno. */
export function toneMarks(pinyin: string): Tone[] {
  const tones: Tone[] = [];
  for (const char of pinyin.normalize('NFD')) {
    const tone = MARKS[char];
    if (tone) tones.push(tone);
  }
  return tones;
}

/** Los tonos que hay que oír en la palabra, o null si no sirve para el entrenador. */
export function drillTones(word: Pick<ToneWord, 'hanzi' | 'pinyin'>): Tone[] | null {
  const characters = Array.from(word.hanzi.trim());
  if (characters.length < 1 || characters.length > 2) return null;
  if (!HAN.test(word.hanzi.trim())) return null;
  if (characters.some((char) => SANDHI_CHARACTERS.has(char))) return null;
  if (characters.length === 1 && POLYPHONES.has(characters[0])) return null;

  const tones = toneMarks(word.pinyin);
  if (tones.length !== characters.length) return null;
  for (let i = 1; i < tones.length; i += 1) {
    if (tones[i - 1] === 3 && tones[i] === 3) return null;
  }
  return tones;
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface ToneSessionOptions {
  size?: number;
  random?: () => number;
  /**
   * Tono a entrenar: 6 de cada 10 palabras lo llevan y el resto no, para que haya que
   * distinguirlo y no baste con pulsar siempre el mismo botón.
   */
  focus?: Tone;
}

/**
 * Una ronda: primero sílabas sueltas (4 de cada 10), luego parejas. Si falta de un
 * tipo, se completa con el otro. Sin repetir palabra.
 */
export function buildToneSession(
  words: readonly ToneWord[],
  { size = 10, random = Math.random, focus }: ToneSessionOptions = {},
): ToneItem[] {
  const seen = new Set<string>();
  const singles: ToneItem[] = [];
  const pairs: ToneItem[] = [];

  for (const word of words) {
    const hanzi = word.hanzi.trim();
    if (seen.has(hanzi)) continue;
    const tones = drillTones(word);
    if (!tones) continue;
    seen.add(hanzi);
    (tones.length === 1 ? singles : pairs).push({ ...word, hanzi, tones });
  }

  if (!focus) return pickMix(singles, pairs, size, random);

  const has = (item: ToneItem) => item.tones.includes(focus);
  const focused = pickMix(singles.filter(has), pairs.filter(has), Math.ceil(size * 0.6), random);
  const rest = pickMix(
    singles.filter((item) => !has(item)),
    pairs.filter((item) => !has(item)),
    size - focused.length,
    random,
  );
  // Barajadas antes de poner las sueltas delante: si no, las del tono del foco
  // saldrían siempre primero y bastaría con pulsar ese tono hasta que cambie.
  return shuffle([...focused, ...rest], random).sort((a, b) => a.tones.length - b.tones.length);
}

function pickMix(
  singles: readonly ToneItem[],
  pairs: readonly ToneItem[],
  size: number,
  random: () => number,
): ToneItem[] {
  const wantSingles = Math.round(size * 0.4);
  const pickedSingles = shuffle(singles, random).slice(0, wantSingles);
  const pickedPairs = shuffle(pairs, random).slice(0, size - pickedSingles.length);
  const extraSingles = shuffle(
    singles.filter((item) => !pickedSingles.includes(item)),
    random,
  ).slice(0, size - pickedSingles.length - pickedPairs.length);

  return [...pickedSingles, ...extraSingles, ...pickedPairs];
}

export interface ToneGrade {
  correct: boolean;
  perSyllable: boolean[];
}

export function gradeTones(expected: readonly Tone[], given: readonly Tone[]): ToneGrade {
  const perSyllable = expected.map((tone, index) => given[index] === tone);
  return { correct: perSyllable.every(Boolean) && given.length === expected.length, perSyllable };
}

export interface ToneAnswer {
  expected: readonly Tone[];
  given: readonly Tone[];
}

export interface ToneConfusion {
  /** El tono que sonaba. */
  heard: Tone;
  /** El que se eligió. */
  chose: Tone;
  count: number;
}

export interface ToneSummary {
  correct: number;
  total: number;
  /** Aciertos por tono, contando sílabas. */
  byTone: Record<Tone, { right: number; total: number }>;
  /** Las confusiones, de la más frecuente a la menos. */
  confusions: ToneConfusion[];
  /** El tono con menos aciertos, si se falló alguno. */
  weakest: Tone | null;
}

export function summarizeToneSession(answers: readonly ToneAnswer[]): ToneSummary {
  const byTone = {
    1: { right: 0, total: 0 },
    2: { right: 0, total: 0 },
    3: { right: 0, total: 0 },
    4: { right: 0, total: 0 },
  } as Record<Tone, { right: number; total: number }>;
  const confusionCounts = new Map<string, ToneConfusion>();
  let correct = 0;

  for (const answer of answers) {
    if (gradeTones(answer.expected, answer.given).correct) correct += 1;
    answer.expected.forEach((heard, index) => {
      const chose = answer.given[index];
      byTone[heard].total += 1;
      if (chose === heard) {
        byTone[heard].right += 1;
      } else if (chose) {
        const key = `${heard}-${chose}`;
        const entry = confusionCounts.get(key) ?? { heard, chose, count: 0 };
        entry.count += 1;
        confusionCounts.set(key, entry);
      }
    });
  }

  const confusions = [...confusionCounts.values()].sort(
    (a, b) => b.count - a.count || a.heard - b.heard || a.chose - b.chose,
  );

  // El de menor acierto; si empatan, el que más veces se ha fallado.
  let weakest: Tone | null = null;
  let weakestRate = 1;
  let weakestMisses = 0;
  for (const tone of TONES) {
    const { right, total } = byTone[tone];
    if (total === 0) continue;
    const rate = right / total;
    const misses = total - right;
    if (rate < weakestRate || (weakest !== null && rate === weakestRate && misses > weakestMisses)) {
      weakest = tone;
      weakestRate = rate;
      weakestMisses = misses;
    }
  }

  return { correct, total: answers.length, byTone, confusions, weakest };
}
