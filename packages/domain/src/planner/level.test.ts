import {
  DIAGNOSTIC_PASS,
  DIAGNOSTIC_WORDS_PER_LEVEL,
  EXAM_PACE_MAX_NEW_PER_DAY,
  EXAM_REVIEW_BUFFER_DAYS,
  LEVEL_UP_GRAMMAR_RATIO,
  LEVEL_UP_WORD_RATIO,
  diagnosticPositions,
  examPace,
  levelExamReadiness,
  levelUpStatus,
  nextDiagnosticLevel,
  nextLevelToPromote,
  placeFromDiagnostic,
  preferLevel,
  type LevelMastery,
} from './level';

function mastery(level: number, overrides: Partial<LevelMastery> = {}): LevelMastery {
  const totals: Record<number, [number, number]> = { 1: [300, 49], 2: [203, 59], 3: [506, 57] };
  const [words, grammar] = totals[level] ?? [0, 0];
  return {
    level,
    total_words: words,
    settled_words: 0,
    introduced_words: 0,
    total_grammar: grammar,
    seen_grammar: 0,
    ...overrides,
  };
}

describe('umbral de subida de nivel', () => {
  it('fija el umbral en el 80 % de las palabras asentadas y toda la gramática vista', () => {
    expect(LEVEL_UP_WORD_RATIO).toBe(0.8);
    expect(LEVEL_UP_GRAMMAR_RATIO).toBe(1);
  });

  it('240 de 300 palabras asentadas y 49 de 49 puntos de gramática: listo', () => {
    const status = levelUpStatus(mastery(1, { settled_words: 240, seen_grammar: 49 }));
    expect(status).toEqual({ ready: true, words_needed: 0, grammar_needed: 0, words_target: 240 });
  });

  it('239 de 300: le falta una palabra', () => {
    const status = levelUpStatus(mastery(1, { settled_words: 239, seen_grammar: 49 }));
    expect(status.ready).toBe(false);
    expect(status.words_needed).toBe(1);
  });

  it('todas las palabras y 48 de 49 puntos: le falta un punto de gramática', () => {
    const status = levelUpStatus(mastery(1, { settled_words: 300, seen_grammar: 48 }));
    expect(status.ready).toBe(false);
    expect(status.grammar_needed).toBe(1);
  });

  it('un nivel sin palabras nunca está listo', () => {
    expect(levelUpStatus(mastery(4)).ready).toBe(false);
  });
});

describe('nextLevelToPromote', () => {
  const ready1 = mastery(1, { settled_words: 240, seen_grammar: 49 });

  it('listo en HSK 1 y HSK 2 con palabras: sube a 2', () => {
    expect(nextLevelToPromote(1, [ready1, mastery(2)])).toBe(2);
  });

  it('listo en HSK 3 sin HSK 4 en la base: no sube', () => {
    const ready3 = mastery(3, { settled_words: 506, seen_grammar: 57 });
    expect(nextLevelToPromote(3, [ready3, mastery(4)])).toBeNull();
    expect(nextLevelToPromote(3, [ready3])).toBeNull();
  });

  it('sin el umbral cumplido no sube', () => {
    expect(nextLevelToPromote(1, [mastery(1, { settled_words: 100 }), mastery(2)])).toBeNull();
  });
});

describe('examPace', () => {
  const common = {
    goal: 'exam' as const,
    exam_level: 3,
    exam_date: '2026-12-19',
    current_level: 1,
    today: '2026-11-27',
    base_new_per_day: 10,
  };

  it('deja una semana de repaso antes del examen', () => {
    expect(EXAM_REVIEW_BUFFER_DAYS).toBe(7);
    expect(EXAM_PACE_MAX_NEW_PER_DAY).toBe(30);
  });

  it('de HSK 1 a un examen de HSK 3 en 22 días con todo por introducir: el máximo y no llega', () => {
    const pace = examPace({ ...common, masteries: [mastery(1), mastery(2), mastery(3)] });
    expect(pace).toEqual({
      new_per_day: 30,
      base_new_per_day: 10,
      accelerated: true,
      reachable: false,
      remaining_words: 1009,
      days_left: 15,
      exam_level: 3,
      exam_date: '2026-12-19',
    });
  });

  it('con 150 palabras pendientes en 15 días basta el ajuste: no acelera', () => {
    const masteries = [
      mastery(1, { introduced_words: 300 }),
      mastery(2, { introduced_words: 203 }),
      mastery(3, { introduced_words: 356 }),
    ];
    const pace = examPace({ ...common, masteries });
    expect(pace?.new_per_day).toBe(10);
    expect(pace?.accelerated).toBe(false);
    expect(pace?.reachable).toBe(true);
  });

  it('con 300 pendientes acelera a 20 al día', () => {
    const masteries = [
      mastery(1, { introduced_words: 300 }),
      mastery(2, { introduced_words: 203 }),
      mastery(3, { introduced_words: 206 }),
    ];
    const pace = examPace({ ...common, masteries });
    expect(pace?.new_per_day).toBe(20);
    expect(pace?.accelerated).toBe(true);
    expect(pace?.reachable).toBe(true);
  });

  it('cuenta sólo desde el nivel actual', () => {
    const pace = examPace({
      ...common,
      current_level: 2,
      masteries: [mastery(1), mastery(2, { introduced_words: 203 }), mastery(3, { introduced_words: 206 })],
    });
    expect(pace?.remaining_words).toBe(300);
  });

  it('quien sólo aprende no tiene ritmo de examen', () => {
    expect(examPace({ ...common, goal: 'learn', masteries: [mastery(1)] })).toBeNull();
  });

  it('un examen del nivel actual también tiene ritmo: el que falta de ese nivel', () => {
    const pace = examPace({ ...common, exam_level: 1, masteries: [mastery(1, { introduced_words: 250 })] });
    expect(pace).toMatchObject({
      new_per_day: 10,
      accelerated: false,
      reachable: true,
      remaining_words: 50,
      exam_level: 1,
    });
  });

  it('un examen de un nivel ya superado no tiene ritmo', () => {
    expect(examPace({ ...common, exam_level: 1, current_level: 2, masteries: [mastery(1), mastery(2)] })).toBeNull();
  });

  it('sin fecha o con la fecha pasada no acelera', () => {
    const masteries = [mastery(1), mastery(2), mastery(3)];
    expect(examPace({ ...common, exam_date: null, masteries })).toBeNull();
    expect(examPace({ ...common, exam_date: '2026-11-27', masteries })).toBeNull();
    expect(examPace({ ...common, exam_date: '2026-10-01', masteries })).toBeNull();
  });

  it('a tres días del examen reparte en un día útil', () => {
    const pace = examPace({
      ...common,
      exam_date: '2026-11-30',
      masteries: [mastery(1, { introduced_words: 300 }), mastery(2, { introduced_words: 203 }), mastery(3, { introduced_words: 500 })],
    });
    expect(pace?.days_left).toBe(1);
    expect(pace?.new_per_day).toBe(10);
  });
});

describe('levelExamReadiness', () => {
  it('redondea hacia abajo: no da por alcanzado un porcentaje que no lo está', () => {
    const readiness = levelExamReadiness([mastery(1, { settled_words: 239 })], 1);
    expect(readiness?.percent).toBe(79);
  });

  it('suma los niveles hasta el del examen', () => {
    const readiness = levelExamReadiness([
      mastery(1, { settled_words: 200, seen_grammar: 40 }),
      mastery(2, { settled_words: 50, seen_grammar: 10 }),
      mastery(3),
    ], 3);
    expect(readiness).toEqual({
      exam_level: 3,
      settled_words: 250,
      total_words: 1009,
      seen_grammar: 50,
      total_grammar: 165,
      // 250 de 1009 es el 24,8 %: hacia abajo.
      percent: 24,
    });
  });

  it('sin los datos de un nivel no inventa la preparación', () => {
    expect(levelExamReadiness([mastery(1), mastery(3)], 3)).toBeNull();
  });
});

describe('diagnóstico multinivel', () => {
  const levels = [1, 2, 3] as const;
  const answers = (level: number, known: number, total = DIAGNOSTIC_WORDS_PER_LEVEL) =>
    Array.from({ length: total }, (_, index) => ({ level, known: index < known }));

  it('seis palabras por nivel; pasa quien reconoce cinco', () => {
    expect(DIAGNOSTIC_WORDS_PER_LEVEL).toBe(6);
    expect(DIAGNOSTIC_PASS).toBe(5);
  });

  it('ubica según los niveles superados seguidos', () => {
    expect(placeFromDiagnostic([], levels)).toBe(1);
    expect(placeFromDiagnostic(answers(1, 4), levels)).toBe(1);
    expect(placeFromDiagnostic([...answers(1, 5), ...answers(2, 4)], levels)).toBe(2);
    expect(placeFromDiagnostic([...answers(1, 6), ...answers(2, 5), ...answers(3, 2)], levels)).toBe(3);
    expect(placeFromDiagnostic([...answers(1, 6), ...answers(2, 6), ...answers(3, 6)], levels)).toBe(3);
  });

  it('pregunta el nivel siguiente sólo si el anterior está superado', () => {
    expect(nextDiagnosticLevel([], levels)).toBe(1);
    expect(nextDiagnosticLevel(answers(1, 2, 3), levels)).toBe(1);
    expect(nextDiagnosticLevel(answers(1, 5), levels)).toBe(2);
    expect(nextDiagnosticLevel(answers(1, 4), levels)).toBeNull();
    expect(nextDiagnosticLevel([...answers(1, 6), ...answers(2, 6), ...answers(3, 6)], levels)).toBeNull();
  });

  it('termina en cuanto el nivel ya no se puede superar: dos «no» de seis', () => {
    const no = (level: number) => ({ level, known: false });
    const yes = (level: number) => ({ level, known: true });
    expect(nextDiagnosticLevel([yes(1), no(1), no(1)], levels)).toBeNull();
    expect(nextDiagnosticLevel([...answers(1, 6), no(2), no(2)], levels)).toBeNull();
    expect(placeFromDiagnostic([...answers(1, 6), no(2), no(2)], levels)).toBe(2);
    // Un «no» todavía deja pasar.
    expect(nextDiagnosticLevel([no(1)], levels)).toBe(1);
  });

  it('reparte las palabras por la lista de frecuencia del nivel', () => {
    expect(diagnosticPositions(300, 6)).toEqual([25, 75, 125, 175, 225, 275]);
    expect(diagnosticPositions(4, 6)).toEqual([0, 1, 2, 3]);
    expect(diagnosticPositions(0, 6)).toEqual([]);
  });
});

describe('preferLevel', () => {
  const items = [
    { id: 'a', hsk_level: 1 },
    { id: 'b', hsk_level: 2 },
    { id: 'c', hsk_level: 2 },
  ];

  it('con contenido del nivel, sólo ese', () => {
    expect(preferLevel(items, 2).map((item) => item.id)).toEqual(['b', 'c']);
  });

  it('sin contenido del nivel, el del nivel más alto por debajo', () => {
    expect(preferLevel(items, 3).map((item) => item.id)).toEqual(['b', 'c']);
  });

  it('sin nada por debajo, nada', () => {
    expect(preferLevel([{ id: 'x', hsk_level: 3 }], 1)).toEqual([]);
  });
});
