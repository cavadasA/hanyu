import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { clearReviewSession, saveReviewSession } from '../lib/reviewSessionStore';
import { clearAllExamProgress, saveExamProgress } from '../exam/examProgressStore';
import TodayScreen from './TodayScreen';

const mockGetToday = jest.fn();
const mockAcknowledgeLevelUp = jest.fn();
const mockGetDashboard = jest.fn();
const mockPush = jest.fn();
const mockGetSettings = jest.fn();
// El último callback de foco, para simular que se vuelve a Hoy desde otra pestaña.
const mockFocus: { current: null | (() => void | (() => void)) } = { current: null };

jest.mock('../lib/data', () => ({
  getData: () => ({
    today: { getToday: () => mockGetToday() },
    stats: { getDashboard: () => mockGetDashboard() },
    level: { acknowledgeLevelUp: () => mockAcknowledgeLevelUp() },
    settings: { getSettings: () => mockGetSettings() },
  }),
}));

jest.mock('../session/SessionProvider', () => ({
  useSession: () => ({ session: { user: { id: 'user-1' } } }),
}));

jest.mock('expo-router', () => {
  const React = jest.requireActual('react');

  return {
    useFocusEffect: (callback: () => void | (() => void)) => {
      mockFocus.current = callback;
      React.useEffect(callback, [callback]);
    },
    useRouter: () => ({ push: mockPush }),
  };
});

const payload = {
  profile: { current_level: 2 },
  flashcards: { deck_size: 150, due: 18, new_target: 10, review_target: 200, completed: 2 },
  exercises: { target: 5, completed: 0 },
  reading: {
    target: 1,
    completed: 0,
    level: 2,
    next: { slug: 'r1', title: 'Cafe', hsk_level: 2, format: 'story' },
  },
  progress: { completed_blocks: 1, total_blocks: 3 },
};

const completedPayload = {
  ...payload,
  flashcards: { deck_size: 150, due: 0, new_target: 10, review_target: 200, completed: 20 },
  exercises: { target: 5, completed: 5 },
  reading: { target: 1, completed: 1, level: 2, next: null },
  progress: { completed_blocks: 3, total_blocks: 3 },
};

const dashboard = {
  streak: { current: 12, longest: 30 },
  cards: { total: 150, due: 18, by_status: { new: 100, learning: 30, review: 20 } },
};

async function renderToday() {
  await act(async () => {
    await render(<TodayScreen />);
  });
}

describe('TodayScreen', () => {
  beforeEach(async () => {
    mockGetToday.mockReset();
    mockGetDashboard.mockReset();
    mockPush.mockReset();
    mockGetSettings.mockReset().mockResolvedValue({ goal: 'learn' });
    await clearReviewSession();
    await clearAllExamProgress();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders date and the current level badge without greeting', async () => {
    mockGetToday.mockResolvedValue({ ...payload, profile: { ...payload.profile, current_level: 3 } });
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    expect(screen.getByText('HSK 3')).toBeTruthy();
    expect(screen.queryByText('Good morning')).toBeNull();
  });

  it('shows progress card with streak and block progress', async () => {
    mockGetToday.mockResolvedValue(payload);
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    expect(screen.getByTestId('progress-ring')).toBeTruthy();
    expect(screen.getByText('12 días de racha')).toBeTruthy();
    expect(screen.getByText(/1 de 3 bloques completados hoy/)).toBeTruthy();
  });

  // P4: salir del simulacro con «Guardar y salir» lo deja a medias; Hoy lo recuerda.
  it('avisa del simulacro a medias y lo reanuda', async () => {
    await saveExamProgress('user-1', {
      level: 3,
      form_code: 'A',
      phase: 'reading',
      phase_start: Date.now(),
      started_at: new Date().toISOString(),
      picks: {},
    });
    mockGetToday.mockResolvedValue(payload);
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    expect(screen.getByText('Tienes un simulacro a medias')).toBeTruthy();
    await fireEvent.press(screen.getByText('Reanudar simulacro'));
    expect(screen.getByText(/HSK 3, forma A/)).toBeTruthy();
    expect(mockPush).toHaveBeenLastCalledWith('/exam/A?level=3');
  });

  it('sin simulacro a medias no hay aviso', async () => {
    mockGetToday.mockResolvedValue(payload);
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    expect(screen.queryByText('Tienes un simulacro a medias')).toBeNull();
  });

  // UX-09: «Ver analítica» llevaba a la misma pantalla que «Tu progreso» en Tú.
  it('«Ver progreso» abre Progreso dentro de Tú', async () => {
    mockGetToday.mockResolvedValue(payload);
    mockGetDashboard.mockResolvedValue(dashboard);
    await renderToday();

    await fireEvent.press(screen.getByText('Ver progreso'));
    expect(mockPush).toHaveBeenLastCalledWith('/you/progress', { withAnchor: true });
  });

  // El nivel y la fecha del examen se cambian en el plan: Hoy da la puerta.
  it('el nivel de la cabecera abre el plan de estudio', async () => {
    mockGetToday.mockResolvedValue(payload);
    mockGetDashboard.mockResolvedValue(dashboard);
    await renderToday();

    await fireEvent.press(screen.getByRole('button', { name: /Plan de estudio/ }));
    expect(mockPush).toHaveBeenLastCalledWith('/you/plan', { withAnchor: true });
  });

  // La etiqueta parecía un rótulo: ahora lleva una flecha y la cuenta atrás también abre el plan.
  it('la etiqueta de nivel se ve como un enlace', async () => {
    mockGetToday.mockResolvedValue(payload);
    mockGetDashboard.mockResolvedValue(dashboard);
    await renderToday();
    expect(screen.getByTestId('level-link-chevron')).toBeTruthy();
  });

  it('la cuenta atrás del examen abre el plan de estudio', async () => {
    mockGetToday.mockResolvedValue(payload);
    mockGetDashboard.mockResolvedValue(dashboard);
    mockGetSettings.mockResolvedValue({ goal: 'exam', exam_level: 2, exam_date: '2099-01-01' });
    await renderToday();

    await fireEvent.press(screen.getByRole('button', { name: /para tu examen de HSK 2/ }));
    expect(mockPush).toHaveBeenLastCalledWith('/you/plan', { withAnchor: true });
  });

  // UX-09: la primera acción quedaba debajo de la racha y de filas sin botón.
  describe('siguiente paso', () => {
    const steps = [
      { kind: 'reviews', status: 'unavailable', payload: {} },
      { kind: 'new_items', status: 'ready', payload: { count: 10, unit_title: '方位名词', unit_level: 1 } },
      { kind: 'exercises', status: 'ready', payload: { completed: 0, target: 5 } },
    ];

    it('va arriba, antes de la racha y del plan, con su acción', async () => {
      mockGetToday.mockResolvedValue({ ...payload, steps });
      mockGetDashboard.mockResolvedValue(dashboard);
      await renderToday();

      const text = screen.getAllByText(/./).map((node) => String(node.props.children)).join('\n');
      expect(text.indexOf('Siguiente paso')).toBeGreaterThan(-1);
      expect(text.indexOf('Siguiente paso')).toBeLessThan(text.indexOf('de racha'));
      expect(text.indexOf('Siguiente paso')).toBeLessThan(text.indexOf('Tu plan de hoy'));
      // La acción está una sola vez: en el plan, ese paso ya no repite el botón.
      expect(screen.getAllByText('Empezar a aprender')).toHaveLength(1);

      await fireEvent.press(screen.getByText('Empezar a aprender'));
      expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/cards', params: { mode: 'learn', start: '1', at: expect.any(String) } }, { withAnchor: true });
    });

    it('con una sesión a medias, lo siguiente es retomarla y no se propone otro paso', async () => {
      mockGetToday.mockResolvedValue({ ...payload, steps });
      mockGetDashboard.mockResolvedValue(dashboard);
      await saveReviewSession({
        session_id: 's1', deck_id: null, card_ids: ['a', 'b'], index: 1, mode: 'learn', skill: 'recognition',
        started_at: Date.now(), reviewed: 1, stats: { reviewed: 1, correct: 1, again: 0 },
      });
      await renderToday();

      expect(screen.getByText('Continuar')).toBeTruthy();
      expect(screen.queryByText('Siguiente paso')).toBeNull();
    });
  });

  // Expresión no salía en Hoy: ahora es un bloque opcional, fuera de la racha.
  it('ofrece Expresión como bloque opcional que no cuenta para la racha', async () => {
    mockGetToday.mockResolvedValue(payload);
    mockGetDashboard.mockResolvedValue(dashboard);
    await renderToday();

    expect(screen.getByText('Si te sobra tiempo')).toBeTruthy();
    expect(screen.getByText(/No cuenta para la racha/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Abrir Expresión'));
    expect(mockPush).toHaveBeenLastCalledWith('/practice/expression', { withAnchor: true });
  });

  // El primer día, el héroe de Hoy decía «0 días de racha · Récord: 0 días».
  it('el primer día invita a empezar la racha en vez de enseñar ceros', async () => {
    mockGetToday.mockResolvedValue(payload);
    mockGetDashboard.mockResolvedValue({ ...dashboard, streak: { current: 0, longest: 0 } });

    await renderToday();

    expect(screen.getByText('Tu primer día')).toBeTruthy();
    expect(screen.getByText('Empieza hoy tu racha')).toBeTruthy();
    expect(screen.queryByText(/0 días de racha/)).toBeNull();
    expect(screen.queryByText(/Récord: 0/)).toBeNull();
  });

  it('opens mobile exercises and readings from the plan card', async () => {
    mockGetToday.mockResolvedValue(payload);
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    // La sesión va a pantalla completa y empieza sin portada.
    await fireEvent.press(screen.getByText('Empezar ejercicios'));
    expect(mockPush).toHaveBeenLastCalledWith('/exercises');

    await fireEvent.press(screen.getByText('Empezar lectura'));
    expect(mockPush).toHaveBeenLastCalledWith(
      { pathname: '/reading/[id]', params: { id: 'r1' } },
    );
  });

  // H22: «Empezar lectura» abría la lista y no la lectura que proponía el plan.
  it('«Empezar lectura» abre la lectura propuesta, con pinyin si es con ayuda', async () => {
    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [{ kind: 'reading', status: 'ready', payload: { id: 'casa-03', assisted: true }, why: [{ kind: 'with_help', ratio: 0.4 }] }],
    });
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    expect(screen.getByText('Con el pinyin activado para ayudarte: conoces el 40 % de las palabras')).toBeTruthy();
    await fireEvent.press(screen.getByText('Empezar lectura'));
    expect(mockPush).toHaveBeenLastCalledWith(
      { pathname: '/reading/[id]', params: { id: 'casa-03', pinyin: '1' } },
    );
  });

  it('una lectura ideal se abre sin forzar el pinyin', async () => {
    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [{ kind: 'reading', status: 'ready', payload: { id: 'casa-03' } }],
    });
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();
    await fireEvent.press(screen.getByText('Empezar lectura'));

    expect(mockPush).toHaveBeenLastCalledWith(
      { pathname: '/reading/[id]', params: { id: 'casa-03' } },
    );
  });

  it('shows active session banner when a review is in progress', async () => {
    mockGetToday.mockResolvedValue(payload);
    mockGetDashboard.mockResolvedValue(dashboard);
    await saveReviewSession({
      session_id: 's1',
      deck_id: null,
      card_ids: Array.from({ length: 20 }, (_, index) => `card-${index}`),
      index: 5,
      mode: 'recognition',
      started_at: Date.now(),
      reviewed: 5,
      stats: { reviewed: 5, correct: 5, again: 0 },
    });

    await renderToday();

    expect(screen.getByText(/Quedan 15 tarjetas/)).toBeTruthy();
    // UX-02: un toque retoma la sesión; antes sólo abría Repasos, con otro «Continuar».
    await fireEvent.press(screen.getByText('Continuar'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/cards', params: { resume: '1', at: expect.any(String) } });
  });

  it('renders completed state with extra practice when all blocks are complete', async () => {
    mockGetToday.mockResolvedValue(completedPayload);
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    expect(screen.getByText('¡Sesión completada! Bien hecho.')).toBeTruthy();
    expect(screen.getByText('Repaso rápido')).toBeTruthy();
    expect(screen.getByText('Lectura libre')).toBeTruthy();
    expect(screen.getByText('Ver gramática')).toBeTruthy();
  });

  it('dice qué unidad se está estudiando', async () => {
    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [
        {
          kind: 'new_items',
          status: 'ready',
          payload: { count: 5, unit_title: '离合词', unit_progress: '1/4' },
        },
      ],
    });
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    expect(screen.getByText('离合词')).toBeTruthy();
    expect(screen.getByText('1/4')).toBeTruthy();
  });

  // «Start learning» abría Reviews en modo Review. UX-01: y además en el selector,
  // con un segundo «Empezar sesión»; ahora pide empezar la sesión del paso.
  it('«Empezar a aprender» empieza la sesión de Aprender y «Empezar repasos» la de Repasar', async () => {
    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [
        { kind: 'reviews', status: 'ready', payload: { count: 18, completed: 0, target: 200 } },
        { kind: 'new_items', status: 'ready', payload: { count: 5, unit_title: '离合词', unit_progress: '1/4' } },
      ],
    });
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    await fireEvent.press(screen.getByText('Empezar a aprender'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/cards', params: { mode: 'learn', start: '1', at: expect.any(String) } }, { withAnchor: true });

    await fireEvent.press(screen.getByText('Empezar repasos'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/cards', params: { mode: 'review', start: '1', at: expect.any(String) } }, { withAnchor: true });
  });

  it('muestra el progreso de repasos del plan diario', async () => {
    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [{
        kind: 'reviews',
        status: 'ready',
        payload: { count: 18, completed: 12, target: 200 },
      }],
    });
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    // target es el límite diario (200), no lo que toca hoy: «12 de 200» dejaba la
    // barra casi vacía aunque sólo quedaran 18. Lo de hoy es lo hecho más lo
    // pendiente, sin pasar del límite.
    expect(screen.getByText('Repasadas 12 de 30 hoy')).toBeTruthy();
  });

  it('con más pendientes que el límite diario, el total es el límite', async () => {
    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [{
        kind: 'reviews',
        status: 'ready',
        payload: { count: 250, completed: 12, target: 200 },
      }],
    });
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    expect(screen.getByText('Repasadas 12 de 200 hoy')).toBeTruthy();
  });

  it('abre el punto de gramática de la unidad activa cuando no hay palabras', async () => {
    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [{
        kind: 'new_items',
        status: 'ready',
        payload: {
          grammar_id: 42,
          grammar_only: true,
          unit_level: 1,
          unit_title: '前缀',
          unit_progress: '0/1',
        },
      }],
    });
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();
    await fireEvent.press(screen.getByText('Abrir gramática'));

    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/library/grammar/[id]',
      params: { id: '42', level: '1' },
    }, { withAnchor: true });
  });

  it('explica por qué propone una lectura', async () => {
    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [
        {
          kind: 'reading',
          status: 'ready',
          payload: { id: 'r1' },
          why: [
            { kind: 'reinforces_targets', count: 6 },
            { kind: 'comprehensible', ratio: 0.95 },
          ],
        },
      ],
    });
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    expect(screen.getByText('Refuerza 6 palabras que estás aprendiendo')).toBeTruthy();
  });

  it('dice que no hay lecturas en vez de mostrar un bloque vacío', async () => {
    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [{ kind: 'reading', status: 'unavailable', reason: 'no_content' }],
    });
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    expect(screen.getByText('Todavía no hay lecturas disponibles')).toBeTruthy();
  });

  it('dice de qué nivel es la unidad, porque los títulos se repiten entre niveles', async () => {
    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [{
        kind: 'new_items',
        status: 'ready',
        payload: { count: 5, unit_title: '方位名词', unit_title_es: 'Palabras de lugar', unit_level: 3, unit_progress: '0/9' },
      }],
    });
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    expect(screen.getByText('HSK 3 · 方位名词')).toBeTruthy();
  });

  it('dice la unidad que se estudia también en español', async () => {
    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [{
        kind: 'new_items',
        status: 'ready',
        payload: { count: 5, unit_title: '离合词', unit_title_es: 'Verbos separables', unit_progress: '1/4' },
      }],
    });
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    expect(screen.getByText('离合词')).toBeTruthy();
    expect(screen.getByText('Verbos separables')).toBeTruthy();
  });

  // P4: «Empezar examen» abría Repasos en modo Repasar; ahora el paso es el
  // simulacro, sin exigir fecha, y no se destaca como lo siguiente por hacer.
  // Plan 15: sin nivel fijo, y sólo sale si el plan lo trae. UX-08: «Simulacro HSK»,
  // para no confundirlo con el modo con tiempo de Repasos.
  it('el paso de examen abre el simulacro, con o sin fecha, sin destacarse', async () => {
    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [{ kind: 'exam', status: 'ready', payload: { exam_date: null, level: 2, purpose: 'exam' } }],
    });
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    expect(screen.getByText('Simulacro HSK')).toBeTruthy();
    expect(screen.queryByText(/Simulacro HSK \d/)).toBeNull();
    expect(screen.getByText('Cuando quieras: te dice dónde estás')).toBeTruthy();
    await fireEvent.press(screen.getByText('Hacer un simulacro'));
    expect(mockPush).toHaveBeenLastCalledWith('/exam/next');
  });

  it('con fecha de examen, el paso dice el nivel y la fecha', async () => {
    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [{ kind: 'exam', status: 'ready', payload: { exam_date: '2027-05-15', level: 3, purpose: 'exam' } }],
    });
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    expect(screen.getByText('Tu examen de HSK 3: 15 de mayo de 2027')).toBeTruthy();
  });

  it('como prueba de nivel, el paso lo dice', async () => {
    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [{ kind: 'exam', status: 'ready', payload: { exam_date: null, level: 1, purpose: 'level_check' } }],
    });
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    expect(screen.getByText('Casi has terminado HSK 1: comprueba tu nivel')).toBeTruthy();
  });

  it('sin paso de examen en el plan no hay simulacro', async () => {
    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [{ kind: 'reviews', status: 'ready', payload: { count: 3, completed: 0, target: 200 } }],
    });
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    expect(screen.queryByText('Simulacro HSK')).toBeNull();
    expect(screen.queryByText('Hacer un simulacro')).toBeNull();
  });

  // Plan 16: el camino por niveles.
  it('con level_up avisa de la subida y «Entendido» la da por vista', async () => {
    mockAcknowledgeLevelUp.mockResolvedValue(undefined);
    mockGetToday.mockResolvedValue({
      ...payload,
      profile: { current_level: 2 },
      level_up: { from: 1, to: 2 },
      steps: [],
    });
    mockGetDashboard.mockResolvedValue(dashboard);

    await renderToday();

    expect(screen.getByText('Has subido a HSK 2')).toBeTruthy();
    expect(screen.getByText(
      'Has asentado el 80 % de las palabras de HSK 1 y has visto toda su gramática. Ya tienes el mazo de HSK 2: las palabras nuevas salen de ahí.',
    )).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByText('Entendido'));
    });
    expect(mockAcknowledgeLevelUp).toHaveBeenCalled();
    expect(screen.queryByText('Has subido a HSK 2')).toBeNull();
  });

  it('sin level_up no hay aviso', async () => {
    mockGetToday.mockResolvedValue({ ...payload, level_up: null, steps: [] });
    mockGetDashboard.mockResolvedValue(dashboard);
    await renderToday();
    expect(screen.queryByText(/Has subido a HSK/)).toBeNull();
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

  it('con ritmo de examen lo dice en palabras nuevas', async () => {
    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [{ kind: 'new_items', status: 'ready', payload: { count: 20, unit_title: '离合词', unit_progress: '1/4', pace } }],
    });
    mockGetDashboard.mockResolvedValue(dashboard);
    await renderToday();
    expect(screen.getByText('Ritmo de examen: 25 al día para llegar a HSK 3 el 19 de diciembre de 2026.')).toBeTruthy();
  });

  it('si el ritmo de siempre basta, dice que da tiempo', async () => {
    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [{
        kind: 'new_items',
        status: 'ready',
        payload: { count: 10, unit_title: '离合词', unit_progress: '1/4', pace: { ...pace, new_per_day: 10, accelerated: false } },
      }],
    });
    mockGetDashboard.mockResolvedValue(dashboard);
    await renderToday();
    expect(screen.getByText(
      'Con tu ritmo de 10 al día te da tiempo a ver todo HSK 3 antes del 19 de diciembre de 2026.',
    )).toBeTruthy();
  });

  it('si ni con el máximo da tiempo, lo dice', async () => {
    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [{
        kind: 'new_items',
        status: 'ready',
        payload: { count: 20, unit_title: '离合词', unit_progress: '1/4', pace: { ...pace, new_per_day: 30, reachable: false } },
      }],
    });
    mockGetDashboard.mockResolvedValue(dashboard);
    await renderToday();
    expect(screen.getByText(
      'Ritmo de examen: 30 al día, el máximo. Aun así no da tiempo a ver todo HSK 3 antes del 19 de diciembre de 2026.',
    )).toBeTruthy();
  });

  it('al volver a Hoy desde Tú recarga el plan con el objetivo nuevo', async () => {
    mockGetToday.mockResolvedValue({ ...payload, steps: [] });
    mockGetDashboard.mockResolvedValue(dashboard);
    await renderToday();
    expect(screen.queryByText(/Tu examen de HSK/)).toBeNull();

    mockGetToday.mockResolvedValue({
      ...payload,
      steps: [{ kind: 'exam', status: 'ready', payload: { exam_date: '2026-12-19', level: 3, purpose: 'exam' } }],
    });
    await act(async () => {
      mockFocus.current?.();
    });

    expect(screen.getByText('Tu examen de HSK 3: 19 de diciembre de 2026')).toBeTruthy();
  });
});
