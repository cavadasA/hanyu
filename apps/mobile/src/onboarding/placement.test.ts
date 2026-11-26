import { OFFERED_LEVELS, placeFromDiagnostic } from './placement';

const levels: Record<number, number> = {
  1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 2, 8: 2, 9: 2, 10: 2, 11: 2, 12: 2, 13: 3,
};
const levelOf = (id: number) => levels[id];
const answer = (word_id: number, known: boolean) => ({ word_id, known });

describe('placeFromDiagnostic', () => {
  it('ofrece HSK 1, 2 y 3', () => {
    expect(OFFERED_LEVELS).toEqual([1, 2, 3]);
  });

  it('5 de 6 palabras de HSK 1 reconocidas → HSK 2', () => {
    const answers = [1, 2, 3, 4, 5].map((id) => answer(id, true)).concat(answer(6, false), answer(7, false));
    expect(placeFromDiagnostic(answers, levelOf)).toBe(2);
  });

  it('4 de 6 → HSK 1', () => {
    const answers = [1, 2, 3, 4].map((id) => answer(id, true)).concat(answer(5, false), answer(6, false), answer(7, true));
    expect(placeFromDiagnostic(answers, levelOf)).toBe(1);
  });

  it('sin respuestas → HSK 1', () => {
    expect(placeFromDiagnostic([], levelOf)).toBe(1);
  });

  it('las palabras de HSK 2 no cuentan para pasar de HSK 1', () => {
    const answers = [7, 8, 9].map((id) => answer(id, true)).concat(answer(1, true), answer(2, true));
    expect(placeFromDiagnostic(answers, levelOf)).toBe(1);
  });

  it('5 de 6 de HSK 1 y 5 de 6 de HSK 2 → HSK 3 (Plan 16)', () => {
    const answers = [1, 2, 3, 4, 5].map((id) => answer(id, true)).concat(answer(6, false))
      .concat([7, 8, 9, 10, 11].map((id) => answer(id, true)), answer(12, false), answer(13, false));
    expect(placeFromDiagnostic(answers, levelOf)).toBe(3);
  });
});
