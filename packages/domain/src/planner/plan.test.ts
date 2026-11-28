import { buildDailyPlan, isLevelNearlyComplete, LEVEL_NEARLY_COMPLETE_RATIO } from './plan';

const base = {
  due_reviews: 12,
  relearning: 3,
  active_unit: { code: '2.2.3', title: '离合词', total_words: 4, settled_words: 1 },
  new_allowance: 10,
  readings: [],
  exercises: [],
  exam_date: null,
};

describe('buildDailyPlan', () => {
  it('pone los repasos vencidos antes que nada', () => {
    expect(buildDailyPlan(base).steps[0].kind).toBe('reviews');
  });

  it('pone el reaprendizaje antes que las palabras nuevas', () => {
    const kinds = buildDailyPlan(base).steps.map((step) => step.kind);

    expect(kinds.indexOf('relearning')).toBeLessThan(kinds.indexOf('new_items'));
  });

  it('declara la lectura como no disponible en vez de omitirla', () => {
    const reading = buildDailyPlan(base).steps.find((step) => step.kind === 'reading');

    expect(reading?.status).toBe('unavailable');
    expect(reading?.reason).toBe('no_content');
  });

  it('enciende la lectura en cuanto hay uno que proponer', () => {
    const plan = buildDailyPlan({
      ...base,
      readings: [{ id: 'r1', topic: 'compras', word_ids: [1, 2, 3] }],
      learner: { target_word_ids: [1, 2, 3], known_word_ids: [], recent_content_ids: [], covered_topics: [] },
    });
    const reading = plan.steps.find((step) => step.kind === 'reading');

    expect(reading?.status).toBe('ready');
    expect(reading?.payload?.id).toBe('r1');
  });

  // Plan 15: el simulacro deja de ofrecerse a todos. Quien sólo quiere
  // aprender no ve nada del examen que no haya pedido.
  it('sin objetivo de examen ni nivel casi completo no hay paso de simulacro', () => {
    const plan = buildDailyPlan({
      ...base,
      goal: 'learn',
      current_level: 1,
      level_progress: { settled_units: 3, total_units: 45 },
    });

    expect(plan.steps.find((step) => step.kind === 'exam')).toBeUndefined();
    expect(buildDailyPlan(base).steps.find((step) => step.kind === 'exam')).toBeUndefined();
  });

  it('con objetivo de examen hay paso con la fecha, el nivel del examen y purpose exam', () => {
    const exam = buildDailyPlan({ ...base, goal: 'exam', exam_level: 3, current_level: 1, exam_date: '2027-05-15' })
      .steps.find((step) => step.kind === 'exam');

    expect(exam).toMatchObject({
      status: 'ready',
      payload: { exam_date: '2027-05-15', level: 3, purpose: 'exam' },
    });
  });

  it('con objetivo de examen y sin fecha el paso aparece igual', () => {
    const exam = buildDailyPlan({ ...base, goal: 'exam', exam_level: 2, current_level: 2 })
      .steps.find((step) => step.kind === 'exam');

    expect(exam).toMatchObject({ status: 'ready', payload: { exam_date: null, level: 2, purpose: 'exam' } });
  });

  it('con el nivel actual casi completo ofrece el simulacro como prueba de nivel', () => {
    const exam = buildDailyPlan({
      ...base,
      goal: 'learn',
      current_level: 1,
      level_progress: { settled_units: 41, total_units: 45 },
    }).steps.find((step) => step.kind === 'exam');

    expect(exam).toMatchObject({ status: 'ready', payload: { exam_date: null, level: 1, purpose: 'level_check' } });
  });

  it('el simulacro va al final del plan', () => {
    const plan = buildDailyPlan({ ...base, goal: 'exam', exam_level: 2, current_level: 2 });

    expect(plan.steps[plan.steps.length - 1].kind).toBe('exam');
  });

  it('omite las palabras nuevas cuando el cupo diario está agotado', () => {
    const plan = buildDailyPlan({ ...base, new_allowance: 0 });
    const newItems = plan.steps.find((step) => step.kind === 'new_items');

    expect(newItems?.status).toBe('unavailable');
    expect(newItems?.reason).toBe('daily_limit_reached');
  });

  it('sin mazo no afirma que el cupo de palabras nuevas está agotado', () => {
    const plan = buildDailyPlan({ ...base, new_allowance: 0, deck_size: 0, new_quota_left: 10 });
    const newItems = plan.steps.find((step) => step.kind === 'new_items');

    expect(newItems?.status).toBe('unavailable');
    expect(newItems?.reason).toBe('no_deck');
  });

  it('con cupo pendiente y sin palabras nuevas en los mazos lo dice así', () => {
    const plan = buildDailyPlan({ ...base, new_allowance: 0, deck_size: 300, new_quota_left: 10 });
    const newItems = plan.steps.find((step) => step.kind === 'new_items');

    expect(newItems?.reason).toBe('no_new_words');
  });

  it('con el cupo gastado sigue diciendo que el límite diario está alcanzado', () => {
    const plan = buildDailyPlan({ ...base, new_allowance: 0, deck_size: 300, new_quota_left: 0 });
    const newItems = plan.steps.find((step) => step.kind === 'new_items');

    expect(newItems?.reason).toBe('daily_limit_reached');
  });

  it('declara una unidad no disponible sin afirmar que está completada', () => {
    const plan = buildDailyPlan({ ...base, active_unit: null });
    const newItems = plan.steps.find((step) => step.kind === 'new_items');

    expect(newItems?.reason).toBe('unit_unavailable');
  });

  it('mantiene en la ruta una unidad de patrones para estudiarla en gramática', () => {
    const plan = buildDailyPlan({
      ...base,
      active_unit: {
        code: '1.1',
        title: '前缀',
        total_words: 0,
        settled_words: 0,
        word_count: 0,
        grammar_id: 42,
        total_items: 1,
        settled_items: 0,
      },
    });
    const newItems = plan.steps.find((step) => step.kind === 'new_items');

    expect(newItems).toMatchObject({
      status: 'ready',
      payload: { grammar_id: 42, grammar_only: true, unit_progress: '0/1' },
    });
  });

  it('abre el patrón pendiente de una unidad mixta después de consolidar sus palabras', () => {
    const plan = buildDailyPlan({
      ...base,
      active_unit: {
        code: '2.4',
        title: '比较句',
        total_words: 2,
        settled_words: 2,
        word_count: 2,
        pattern_count: 1,
        grammar_id: 43,
        total_items: 3,
        settled_items: 2,
      },
    });
    const newItems = plan.steps.find((step) => step.kind === 'new_items');

    expect(newItems).toMatchObject({
      status: 'ready',
      payload: { grammar_id: 43, grammar_only: true, unit_progress: '2/3' },
    });
  });

  it('muestra el progreso de todos los elementos de una unidad mixta', () => {
    const plan = buildDailyPlan({
      ...base,
      active_unit: {
        code: '2.4',
        title: '比较句',
        total_words: 2,
        settled_words: 1,
        word_count: 2,
        pattern_count: 1,
        grammar_id: 43,
        total_items: 3,
        settled_items: 1,
      },
    });
    const newItems = plan.steps.find((step) => step.kind === 'new_items');

    expect(newItems?.payload).toMatchObject({ unit_progress: '1/3' });
  });

  it('lleva la unidad activa en el paso de elementos nuevos', () => {
    const newItems = buildDailyPlan(base).steps.find((step) => step.kind === 'new_items');

    expect(newItems?.payload?.unit_title).toBe('离合词');
  });

  // Los títulos de unidad se repiten entre niveles (方位名词 está en HSK 1, 2 y 3):
  // el paso dice de qué nivel es la unidad.
  it('lleva el nivel de la unidad activa', () => {
    const plan = buildDailyPlan({ ...base, active_unit: { ...base.active_unit!, hsk_level: 3 } });
    const newItems = plan.steps.find((step) => step.kind === 'new_items');

    expect(newItems?.payload?.unit_level).toBe(3);
  });

  // P5: el título de la unidad va con su traducción.
  it('lleva también el título en español de la unidad', () => {
    const plan = buildDailyPlan({
      ...base,
      active_unit: { ...base.active_unit!, title_es: 'Verbos separables' },
    });
    const newItems = plan.steps.find((step) => step.kind === 'new_items');

    expect(newItems?.payload).toMatchObject({ unit_title: '离合词', unit_title_es: 'Verbos separables' });
  });

  it('conserva el progreso de la meta de repasos para la pantalla', () => {
    const plan = buildDailyPlan({
      ...base,
      review_completed: 12,
      review_target: 200,
    });
    const reviews = plan.steps.find((step) => step.kind === 'reviews');

    expect(reviews?.payload).toMatchObject({ count: 12, completed: 12, target: 200 });
  });

  // P7: con el umbral de comprensibilidad casi ninguna lectura encajaba, y el
  // plan no proponía lectura casi nunca. Ahora, sin una ideal, propone la más
  // asequible con ayuda (pinyin activado).
  describe('sin lectura ideal', () => {
    const noLearner = { target_word_ids: [], known_word_ids: [], recent_content_ids: [], covered_topics: [] };
    const readingStep = (plan: ReturnType<typeof buildDailyPlan>) =>
      plan.steps.find((step) => step.kind === 'reading');

    it('propone la más asequible, con ayuda', () => {
      const reading = readingStep(buildDailyPlan({
        ...base,
        readings: [
          { id: 'dificil', topic: null, word_ids: [90, 91, 92, 93] },
          { id: 'asequible', topic: null, word_ids: [1, 2, 93, 94] },
        ],
        learner: { ...noLearner, known_word_ids: [1, 2] },
      }));

      expect(reading).toMatchObject({
        status: 'ready',
        payload: { id: 'asequible', assisted: true },
        why: [{ kind: 'with_help', ratio: 0.5 }],
      });
    });

    it('a igualdad, empieza por la primera del catálogo', () => {
      const reading = readingStep(buildDailyPlan({
        ...base,
        readings: [
          { id: 'serie-1', topic: null, word_ids: [90, 91] },
          { id: 'aaa-otra', topic: null, word_ids: [92, 93] },
        ],
        learner: noLearner,
      }));

      expect(reading?.payload).toMatchObject({ id: 'serie-1', assisted: true });
    });

    it('cuenta las palabras que estás estudiando para elegirla', () => {
      const reading = readingStep(buildDailyPlan({
        ...base,
        readings: [
          { id: 'a', topic: null, word_ids: [90, 91] },
          { id: 'b', topic: null, word_ids: [5, 91] },
        ],
        learner: { ...noLearner, learning_word_ids: [5] },
      }));

      expect(reading?.payload).toMatchObject({ id: 'b', assisted: true });
    });

    it('no repite una lectura terminada ni una vista hace poco', () => {
      const reading = readingStep(buildDailyPlan({
        ...base,
        readings: [
          { id: 'leida', topic: null, word_ids: [1, 90] },
          { id: 'reciente', topic: null, word_ids: [1, 91] },
          { id: 'pendiente', topic: null, word_ids: [92, 93] },
        ],
        finished_reading_ids: ['leida'],
        learner: { ...noLearner, known_word_ids: [1], recent_content_ids: ['reciente'] },
      }));

      expect(reading?.payload).toMatchObject({ id: 'pendiente', assisted: true });
    });

    it('si ya las has leído todas, lo dice', () => {
      const reading = readingStep(buildDailyPlan({
        ...base,
        readings: [{ id: 'leida', topic: null, word_ids: [90, 91] }],
        finished_reading_ids: ['leida'],
        learner: noLearner,
      }));

      expect(reading).toMatchObject({ status: 'unavailable', reason: 'no_suitable_content' });
    });

    it('si hay una ideal, gana esa y sin ayuda', () => {
      const ideal = Array.from({ length: 25 }, (_, index) => index + 1);
      const reading = readingStep(buildDailyPlan({
        ...base,
        readings: [
          { id: 'facilisima', topic: null, word_ids: [1, 2] },
          { id: 'ideal', topic: null, word_ids: [...ideal, 99] },
        ],
        learner: { ...noLearner, known_word_ids: ideal },
      }));

      expect(reading?.payload).toEqual({ id: 'ideal' });
    });
  });

  it('resuelve los empates de contenido con un orden estable', () => {
    const plan = buildDailyPlan({
      ...base,
      readings: [
        { id: 'b', topic: 'nuevo', word_ids: [1] },
        { id: 'a', topic: 'nuevo', word_ids: [2] },
      ],
      learner: { target_word_ids: [], known_word_ids: [1, 2], recent_content_ids: [], covered_topics: [] },
    });
    const reading = plan.steps.find((step) => step.kind === 'reading');

    expect(reading?.payload?.id).toBe('a');
  });

  it('distingue no tener lecturas de no haber podido mirarlas', () => {
    // "Todavía no hay lecturas" y "no he podido leer el catálogo" piden cosas
    // distintas al usuario. Colapsarlas en no_content esconde una avería.
    const plan = buildDailyPlan({ ...base, readings: [], readings_unavailable: true });
    const reading = plan.steps.find((step) => step.kind === 'reading');

    expect(reading?.status).toBe('unavailable');
    expect(reading?.reason).toBe('content_unavailable');
  });

  // Hoy decía «Todavía no hay ejercicios disponibles» aunque la unidad activa los
  // tenía: el banco no se rankea y el paso declaraba un hueco que no existe.
  it('sin ejercicios rankeados, lleva a la sesión de ejercicios de la unidad con su progreso', () => {
    const plan = buildDailyPlan({ ...base, unit_exercises: { completed: 2, target: 5 } });
    const exercises = plan.steps.find((step) => step.kind === 'exercises');

    expect(exercises).toEqual({ kind: 'exercises', status: 'ready', payload: { completed: 2, target: 5 } });
  });

  it('sin banco de ejercicios de unidad sigue declarando que no hay', () => {
    const exercises = buildDailyPlan(base).steps.find((step) => step.kind === 'exercises');

    expect(exercises?.status).toBe('unavailable');
    expect(exercises?.reason).toBe('no_content');
  });
});

describe('isLevelNearlyComplete', () => {
  it('usa un umbral explícito del 90 %', () => {
    expect(LEVEL_NEARLY_COMPLETE_RATIO).toBe(0.9);
  });

  it('un nivel sin unidades, o sin datos, no está casi completo', () => {
    expect(isLevelNearlyComplete({ settled_units: 0, total_units: 0 })).toBe(false);
    expect(isLevelNearlyComplete(null)).toBe(false);
    expect(isLevelNearlyComplete(undefined)).toBe(false);
  });

  it('9 de 10 sí; 8 de 10 no', () => {
    expect(isLevelNearlyComplete({ settled_units: 9, total_units: 10 })).toBe(true);
    expect(isLevelNearlyComplete({ settled_units: 8, total_units: 10 })).toBe(false);
  });
});

// Plan 16: el plan sale del nivel actual.
describe('buildDailyPlan por niveles', () => {
  const learner = { target_word_ids: [1, 2, 3], known_word_ids: [], recent_content_ids: [], covered_topics: [] };

  it('con current_level 2 elige la lectura ideal de HSK 2 aunque haya una de HSK 1 mejor', () => {
    const plan = buildDailyPlan({
      ...base,
      current_level: 2,
      readings: [
        { id: 'hsk1', topic: null, word_ids: [1, 2, 3], hsk_level: 1 },
        { id: 'hsk2', topic: null, word_ids: [1], hsk_level: 2 },
      ],
      learner,
    });
    expect(plan.steps.find((step) => step.kind === 'reading')?.payload?.id).toBe('hsk2');
  });

  it('sin lecturas de HSK 2 por leer, elige del nivel anterior', () => {
    const plan = buildDailyPlan({
      ...base,
      current_level: 2,
      readings: [
        { id: 'leida', topic: null, word_ids: [90, 91], hsk_level: 2 },
        { id: 'facil', topic: null, word_ids: [1, 2, 3], hsk_level: 1 },
      ],
      finished_reading_ids: ['leida'],
      learner,
    });
    expect(plan.steps.find((step) => step.kind === 'reading')?.payload?.id).toBe('facil');
  });

  it('sin current_level ni hsk_level se comporta como antes', () => {
    const plan = buildDailyPlan({
      ...base,
      readings: [
        { id: 'a', topic: null, word_ids: [1] },
        { id: 'b', topic: null, word_ids: [1, 2, 3] },
      ],
      learner,
    });
    expect(plan.steps.find((step) => step.kind === 'reading')?.payload?.id).toBe('b');
  });

  const pace = {
    new_per_day: 25,
    base_new_per_day: 10,
    accelerated: true,
    reachable: true,
    remaining_words: 375,
    days_left: 15,
    exam_level: 3,
    exam_date: '2026-12-19',
  };

  it('con ritmo acelerado, palabras nuevas lleva pace', () => {
    const plan = buildDailyPlan({ ...base, pace });
    expect(plan.steps.find((step) => step.kind === 'new_items')?.payload?.pace).toEqual(pace);
  });

  it('con ritmo no acelerado y alcanzable también lleva pace: Hoy dice que da tiempo', () => {
    const calm = { ...pace, new_per_day: 10, accelerated: false };
    const plan = buildDailyPlan({ ...base, pace: calm });
    expect(plan.steps.find((step) => step.kind === 'new_items')?.payload?.pace).toEqual(calm);
  });
});
