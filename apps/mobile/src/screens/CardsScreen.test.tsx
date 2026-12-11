import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import {
  buildResponderGrantEvent,
  buildResponderReleaseEvent,
} from '@testing-library/react-native/dist/event-builder';
import CardsScreen from './CardsScreen';
import { applyReview, emptyState, schedulingParams, MAX_SESSION_SHOWINGS } from '@hanyu/domain';
import {
  clearReviewSession,
  loadReviewSession,
  saveReviewSession,
} from '../lib/reviewSessionStore';

const mockGetDueCards = jest.fn();
const mockReviewCard = jest.fn();
const mockRateCard = jest.fn();
const mockUndoRating = jest.fn();
const mockLoadQueue = jest.fn();
const mockLoadCachedCards = jest.fn();
const mockLogTime = jest.fn();
const mockGetDashboard = jest.fn();
const mockRecordEvent = jest.fn();
const mockPush = jest.fn();
const mockSetParams = jest.fn();
const mockPreviewIntervals = jest.fn((..._args: unknown[]) => ({
  again: 1,
  hard: 2,
  good: 3,
  easy: 4,
}));
let mockRequestRetention = 0.9;
const mockOfflineService = {
  loadQueue: (skill?: string, deckId?: string | null, mode?: string, options?: unknown) =>
    options
      ? mockLoadQueue(skill ?? 'recognition', deckId, mode, options)
      : mode && mode !== 'review'
        ? mockLoadQueue(skill ?? 'recognition', deckId, mode)
        : mockLoadQueue(skill ?? 'recognition', deckId),
  loadCachedCards: (ids: string[]) => mockLoadCachedCards(ids),
  lastDeckSize: null as number | null,
  lastQueueError: null as string | null,
  rateCard: (card: unknown, grade: string, timeMs: number | null) =>
    mockRateCard(card, grade, timeMs),
  undoRating: (reviewId: string) => mockUndoRating(reviewId),
};

jest.mock('@hanyu/domain', () => {
  const actual = jest.requireActual('@hanyu/domain');
  return {
    ...actual,
    previewIntervals: (...args: unknown[]) => mockPreviewIntervals(...args),
  };
});

jest.mock('../lib/data', () => ({
  getData: () => ({
    stats: {
      logTime: (ms: number) => mockLogTime(ms),
      getDashboard: () => mockGetDashboard(),
    },
    events: { recordEvent: (input: unknown) => mockRecordEvent(input) },
  }),
}));

jest.mock('../offline/OfflineReviewProvider', () => ({
  useOfflineReview: () => ({
    service: mockOfflineService,
    ready: true,
    requestRetention: mockRequestRetention,
    pendingCount: 0,
    refreshPendingCount: jest.fn(),
    sync: jest.fn().mockResolvedValue(null),
    syncing: false,
    lastSummary: null,
  }),
}));

let mockSearchParams: Record<string, string> = { deckId: 'd1' };
jest.mock('expo-router', () => {
  const React = jest.requireActual('react');

  return {
    useFocusEffect: (callback: () => void | (() => void)) => {
      React.useEffect(callback, [callback]);
    },
    useRouter: () => ({ push: mockPush, setParams: mockSetParams }),
    useLocalSearchParams: () => mockSearchParams,
  };
});

jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'generated-session' }));

function card(id: string, hanzi: string) {
  return {
    id,
    user_id: 'user-test',
    word_id: id === 'c1' ? 1 : 2,
    skill: 'recognition' as const,
    hanzi,
    pinyin: 'nǐ hǎo',
    meaning_en: 'hello',
    hsk_level: 1,
    scheduling: emptyState(new Date('2099-01-01T00:00:00.000Z')),
    version: 1,
  };
}

function responderGrantEvent() {
  return {
    ...buildResponderGrantEvent(),
    touchHistory: {
      mostRecentTimeStamp: 0,
      numberActiveTouches: 1,
      indexOfSingleActiveTouch: 0,
      touchBank: [
        {
          touchActive: true,
          startPageX: 0,
          startPageY: 0,
          startTimeStamp: 0,
          currentPageX: 0,
          currentPageY: 0,
          currentTimeStamp: 0,
          previousPageX: 0,
          previousPageY: 0,
          previousTimeStamp: 0,
        },
      ],
    },
  };
}

async function renderCards() {
  await act(async () => {
    await render(<CardsScreen />);
  });
}

describe('CardsScreen', () => {
  beforeEach(async () => {
    await clearReviewSession();
    mockOfflineService.lastDeckSize = 150;
    mockOfflineService.lastQueueError = null;
    mockGetDueCards.mockReset();
    mockReviewCard.mockReset();
    mockRateCard.mockReset();
    mockUndoRating.mockReset();
    mockLoadQueue.mockReset();
    mockLoadCachedCards.mockReset();
    mockLoadCachedCards.mockResolvedValue([]);
    mockLogTime.mockReset();
    mockRecordEvent.mockReset();
    mockPush.mockReset();
    mockSetParams.mockReset();
    mockPreviewIntervals.mockReset().mockReturnValue({ again: 1, hard: 2, good: 3, easy: 4 });
    mockRequestRetention = 0.9;
    mockSearchParams = { deckId: 'd1' };
    mockGetDashboard.mockReset().mockResolvedValue({
      cards: { total: 150, due: 2, by_status: { new: 100, learning: 30, review: 20 } },
    });
  });

  afterEach(async () => {
    await clearReviewSession();
  });

  it('renders pre-session view with Reviews heading and Start review button', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好'), card('c2', '谢谢')]);

    await renderCards();

    expect(screen.getByText('Repasos')).toBeTruthy();
    expect(screen.getByText('Empezar sesión')).toBeTruthy();
  });

  it('reveals the answer and advances to the next card after rating during active review', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好'), card('c2', '谢谢')]);
    mockRateCard.mockResolvedValue({ card: card('c1', '你好'), reviewId: 'r1' });

    await renderCards();

    // Start session
    await fireEvent.press(screen.getByText('Empezar sesión'));

    expect(screen.getByText('你好')).toBeTruthy();
    expect(screen.getByText('1/2')).toBeTruthy();

    await fireEvent.press(screen.getByText('Mostrar respuesta'));
    expect(screen.getByText('hello')).toBeTruthy();

    await fireEvent.press(screen.getByText('Bien'));

    expect(screen.getByText('谢谢')).toBeTruthy();
    expect(mockRateCard).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1' }), 'good', expect.any(Number));
    expect(screen.getByText('2/2')).toBeTruthy();
  });

  it('logs study time and shows summary stats when the session ends', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好')]);
    mockRateCard.mockResolvedValue({ card: card('c1', '你好'), reviewId: 'r1' });
    mockLogTime.mockResolvedValue(undefined);

    await renderCards();

    await fireEvent.press(screen.getByText('Empezar sesión'));
    expect(screen.getByText('你好')).toBeTruthy();

    await fireEvent.press(screen.getByText('Mostrar respuesta'));
    await fireEvent.press(screen.getByText('Fácil'));

    expect(screen.getByText('Sesión completada')).toBeTruthy();
    expect(screen.getByText(/Has repasado 1 tarjeta/)).toBeTruthy();
    expect(screen.getByText('Aciertos')).toBeTruthy();
    expect(mockLogTime).toHaveBeenCalledTimes(1);
  });

  it('rates through the offline service and never through the repository', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好'), card('c2', '谢谢')]);
    mockRateCard.mockResolvedValue({ card: card('c1', '你好'), reviewId: 'r1' });

    await renderCards();

    await fireEvent.press(screen.getByText('Empezar sesión'));
    await fireEvent.press(screen.getByText('Mostrar respuesta'));
    await fireEvent.press(screen.getByText('Bien'));

    expect(mockRateCard).toHaveBeenCalledTimes(1);
    expect(mockReviewCard).not.toHaveBeenCalled();
  });

  it('undoes the rating that was actually written', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好'), card('c2', '谢谢')]);
    mockRateCard.mockResolvedValue({ card: card('c1', '你好'), reviewId: 'r1' });
    mockUndoRating.mockResolvedValue(card('c1', '你好'));

    await renderCards();

    await fireEvent.press(screen.getByText('Empezar sesión'));
    await fireEvent.press(screen.getByText('Mostrar respuesta'));
    await fireEvent.press(screen.getByText('Bien'));

    expect(screen.getByText('谢谢')).toBeTruthy();

    // Press undo button
    const undoButton = screen.getByLabelText('Deshacer la última calificación');
    await fireEvent.press(undoButton);

    expect(mockUndoRating).toHaveBeenCalledWith('r1');
    expect(screen.getByText('你好')).toBeTruthy();
    expect(screen.getByText('1/2')).toBeTruthy();
  });

  it('does not roll back the screen when the undo fails', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好'), card('c2', '谢谢')]);
    mockRateCard.mockResolvedValue({ card: card('c1', '你好'), reviewId: 'r1' });
    mockUndoRating.mockRejectedValue(new Error('This rating was already synced'));

    await renderCards();

    await fireEvent.press(screen.getByText('Empezar sesión'));
    await fireEvent.press(screen.getByText('Mostrar respuesta'));
    await fireEvent.press(screen.getByText('Bien'));
    await fireEvent.press(screen.getByLabelText('Deshacer la última calificación'));

    expect(screen.getByText('This rating was already synced')).toBeTruthy();
    expect(screen.getByText('谢谢')).toBeTruthy();
  });

  it('sin mazos propone preparar el plan sin nombrar un nivel fijo', async () => {
    mockSearchParams = {};
    mockOfflineService.lastDeckSize = 0;
    mockGetDashboard.mockResolvedValueOnce({ cards: { total: 0, due: 0, by_status: {} } });
    mockLoadQueue.mockResolvedValue([]);

    await renderCards();

    expect(screen.getByText('Prepara tu plan de estudio')).toBeTruthy();
    expect(screen.queryByText(/HSK 2|HSK 1–2/)).toBeNull();
  });

  it('does not open the diagnostic for an explicitly focused empty deck', async () => {
    mockOfflineService.lastDeckSize = 0;
    mockGetDashboard.mockResolvedValueOnce({ cards: { total: 0, due: 0, by_status: {} } });
    mockLoadQueue.mockResolvedValue([]);

    await renderCards();

    expect(screen.queryByText('Set up your HSK2 study plan')).toBeNull();
    expect(screen.getByText('Lo de hoy está repasado')).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalledWith('/diagnostic');
  });

  // Los ajustes de las tarjetas y las tarjetas en pausa viven donde se repasa, no en Tú.
  it('enlaza los ajustes de repaso y las tarjetas pausadas', async () => {
    mockLoadQueue.mockResolvedValue([]);
    await renderCards();

    await fireEvent.press(screen.getByRole('button', { name: 'Ajustes de repaso' }));
    expect(mockPush).toHaveBeenLastCalledWith('/cards/settings');
    await fireEvent.press(screen.getByRole('button', { name: 'Tarjetas pausadas' }));
    expect(mockPush).toHaveBeenLastCalledWith('/cards/paused');
  });

  it('shows no cards due state when deck exists but no cards are due', async () => {
    mockLoadQueue.mockResolvedValue([]);

    await renderCards();

    expect(screen.getByText('Lo de hoy está repasado')).toBeTruthy();
  });

  it('no pide un número fijo de tarjetas: la cola la decide el servidor', async () => {
    mockLoadQueue.mockResolvedValue([]);

    await renderCards();

    expect(mockLoadQueue).toHaveBeenCalledWith('recognition', 'd1');
    expect(JSON.stringify(mockLoadQueue.mock.calls)).not.toContain('50');
  });

  it('pide la cola de la habilidad seleccionada', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好')]);

    await renderCards();
    await fireEvent.press(screen.getByRole('button', { name: 'Recordar' }));

    await waitFor(() => expect(mockLoadQueue).toHaveBeenLastCalledWith('recall', 'd1'));
  });

  it('recalcula el preview cuando cambia la retención del proveedor', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好')]);

    const view = await act(async () => render(<CardsScreen />));
    await fireEvent.press(screen.getByText('Empezar sesión'));

    expect(mockPreviewIntervals).toHaveBeenLastCalledWith(
      expect.any(Object),
      expect.any(Date),
      expect.objectContaining({ request_retention: 0.9 }),
    );

    mockRequestRetention = 0.95;
    await view.rerender(<CardsScreen />);

    expect(mockPreviewIntervals).toHaveBeenLastCalledWith(
      expect.any(Object),
      expect.any(Date),
      expect.objectContaining({ request_retention: 0.95 }),
    );
  });

  it('en recuerdo pide escribir la respuesta y no revelar la tarjeta', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好')]);
    mockRateCard.mockResolvedValue({ card: card('c1', '你好'), reviewId: 'r1' });

    await renderCards();
    await fireEvent.press(screen.getByRole('button', { name: 'Recordar' }));
    await waitFor(() => expect(mockLoadQueue).toHaveBeenLastCalledWith('recall', 'd1'));
    await fireEvent.press(screen.getByRole('button', { name: 'Empezar sesión' }));

    expect(screen.getByPlaceholderText('Escribe la respuesta')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mostrar respuesta' })).toBeNull();

    await fireEvent.changeText(screen.getByPlaceholderText('Escribe la respuesta'), '你好');
    await fireEvent.press(screen.getByRole('button', { name: 'Comprobar' }));

    expect(mockRateCard).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));

    await waitFor(() => expect(mockRateCard).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'c1' }),
      expect.any(String),
      expect.any(Number),
    ));
  });

  it('shows a back to deck action on the completion screen in focus mode', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好')]);
    mockRateCard.mockResolvedValue({ card: card('c1', '你好'), reviewId: 'r1' });

    await renderCards();
    await fireEvent.press(screen.getByText('Empezar sesión'));
    await fireEvent.press(screen.getByText('Mostrar respuesta'));
    await fireEvent.press(screen.getByText('Bien'));

    expect(screen.getByText('Volver al mazo')).toBeTruthy();
  });

  it('vuelve a presentar dentro de la sesión una tarjeta fallada', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好'), card('c2', '谢谢')]);
    mockRateCard.mockImplementation(async (input: any, grade: any) => ({
      card: {
        ...input,
        scheduling: applyReview(input.scheduling, grade, new Date(), schedulingParams({})).state,
      },
      reviewId: `r-${grade}`,
    }));

    await renderCards();
    await fireEvent.press(screen.getByText('Empezar sesión'));

    await fireEvent.press(screen.getByText('Mostrar respuesta'));
    await fireEvent.press(screen.getByText('Otra vez'));
    await fireEvent.press(screen.getByText('Mostrar respuesta'));
    await fireEvent.press(screen.getByText('Bien'));

    expect(screen.queryByText('Sesión completada')).toBeNull();
    expect(screen.getByText('你好')).toBeTruthy();
  });

  it('deja de reencolar una tarjeta al llegar al tope de pases de la sesión', async () => {
    // Hard sobre una tarjeta en learning es un punto fijo de FSRS: devuelve
    // siempre el mismo paso. Sin tope la sesión no terminaría nunca.
    mockLoadQueue.mockResolvedValue([card('c1', '你好')]);
    mockRateCard.mockImplementation(async (input: any, grade: any) => ({
      card: {
        ...input,
        scheduling: applyReview(input.scheduling, grade, new Date(), schedulingParams({})).state,
      },
      reviewId: `r-${grade}`,
    }));

    await renderCards();
    await fireEvent.press(screen.getByText('Empezar sesión'));

    for (let pass = 0; pass < MAX_SESSION_SHOWINGS; pass += 1) {
      await fireEvent.press(screen.getByText('Mostrar respuesta'));
      await fireEvent.press(screen.getByText('Difícil'));
    }

    expect(screen.getByText('Sesión completada')).toBeTruthy();
    expect(mockRateCard).toHaveBeenCalledTimes(MAX_SESSION_SHOWINGS);
  });

  it('reanuda en la siguiente tarjeta guardada aunque las anteriores ya no estén vencidas', async () => {
    const currentCards = Array.from({ length: 5 }, (_, offset) =>
      card(`c${offset + 5}`, `word-${offset + 5}`),
    );
    mockLoadQueue.mockResolvedValue(currentCards);
    await saveReviewSession({
      session_id: 'saved-session',
      deck_id: 'd1',
      card_ids: Array.from({ length: 10 }, (_, index) => `c${index}`),
      index: 5,
      mode: 'recognition',
      started_at: Date.now(),
      reviewed: 5,
      stats: { reviewed: 5, correct: 4, again: 1 },
    });

    await renderCards();
    await fireEvent.press(screen.getByText('Continuar'));

    expect(screen.getByText('word-5')).toBeTruthy();
    expect(screen.getByText('1/5')).toBeTruthy();
  });

  it('removes a requeued Again card when Undo returns to it', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好'), card('c2', '谢谢')]);
    mockRateCard.mockImplementation(async (input: any, grade: any) => ({
      card: {
        ...input,
        scheduling: applyReview(input.scheduling, grade, new Date(), schedulingParams({})).state,
      },
      reviewId: `r-${grade}`,
    }));
    mockUndoRating.mockResolvedValue(card('c1', '你好'));

    await renderCards();
    await fireEvent.press(screen.getByText('Empezar sesión'));
    await fireEvent.press(screen.getByText('Mostrar respuesta'));
    await fireEvent.press(screen.getByText('Otra vez'));

    expect(screen.getByText('2/3')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Deshacer la última calificación'));

    expect(screen.getByText('你好')).toBeTruthy();
    expect(screen.getByText('1/2')).toBeTruthy();
  });

  it('persists the rewound position after a successful Undo', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好'), card('c2', '谢谢')]);
    mockRateCard.mockResolvedValue({ card: card('c1', '你好'), reviewId: 'r1' });
    mockUndoRating.mockResolvedValue(card('c1', '你好'));

    await renderCards();
    await fireEvent.press(screen.getByText('Empezar sesión'));
    await fireEvent.press(screen.getByText('Mostrar respuesta'));
    await fireEvent.press(screen.getByText('Bien'));
    await fireEvent.press(screen.getByLabelText('Deshacer la última calificación'));

    await waitFor(async () => {
      await expect(loadReviewSession()).resolves.toMatchObject({
        index: 0,
        reviewed: 0,
        card_ids: ['c1', 'c2'],
        stats: { reviewed: 0, correct: 0, again: 0 },
      });
    });
  });

  it('discards the resumable session from the CardsScreen banner', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好')]);
    await saveReviewSession({
      session_id: 'discard-me',
      deck_id: 'd1',
      card_ids: ['c1'],
      index: 0,
      mode: 'recognition',
      started_at: Date.now(),
      reviewed: 0,
      stats: { reviewed: 0, correct: 0, again: 0 },
    });

    await renderCards();
    await fireEvent.press(screen.getByText('Descartar'));

    expect(screen.queryByText('Continuar')).toBeNull();
    await expect(loadReviewSession()).resolves.toBeNull();
  });

  // «Start learning» en Hoy abría Reviews en modo Review.
  it('abre en el modo que pide la ruta', async () => {
    mockSearchParams = { deckId: 'd1', mode: 'learn', at: '1' };
    mockLoadQueue.mockResolvedValue([]);

    await renderCards();

    expect(mockLoadQueue).toHaveBeenLastCalledWith('recognition', 'd1', 'learn');
  });

  // Tras una sesión, «Deck breakdown» y «N due» seguían con los números de antes.
  it('al cerrar una sesión vuelve a pedir la cola y los contadores', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好'), card('c2', '谢谢')]);
    await renderCards();
    await fireEvent.press(screen.getByText('Empezar sesión'));
    const queues = mockLoadQueue.mock.calls.length;
    const dashboards = mockGetDashboard.mock.calls.length;

    await fireEvent.press(screen.getByLabelText('Cerrar la sesión de repaso'));

    await waitFor(() => expect(mockLoadQueue.mock.calls.length).toBeGreaterThan(queues));
    expect(mockGetDashboard.mock.calls.length).toBeGreaterThan(dashboards);
  });

  // Cambiar de habilidad sin pendientes tapaba toda la pantalla con el spinner
  // mientras llegaba el dashboard: la pantalla parpadeaba en cada toque.
  it('cambiar de opción no sustituye la pantalla por el spinner', async () => {
    mockSearchParams = {};
    mockLoadQueue.mockResolvedValue([]);
    await renderCards();
    expect(screen.getByText('Modo de estudio')).toBeTruthy();

    let releaseDashboard: (value: unknown) => void = () => undefined;
    mockGetDashboard.mockReturnValueOnce(new Promise((resolve) => { releaseDashboard = resolve; }));
    await fireEvent.press(screen.getByText('Escuchar'));
    await waitFor(() => expect(mockLoadQueue).toHaveBeenLastCalledWith('listening', null));

    expect(screen.getByText('Modo de estudio')).toBeTruthy();
    await act(async () => {
      releaseDashboard({ cards: { total: 150, due: 0, by_status: {} } });
    });
    expect(screen.getByText('Modo de estudio')).toBeTruthy();
  });

  it('en modo Learn solo entran elementos nuevos', async () => {
    mockLoadQueue.mockResolvedValue([]);

    await renderCards();
    await fireEvent.press(screen.getByText('Aprender'));

    expect(mockLoadQueue).toHaveBeenLastCalledWith('recognition', 'd1', 'learn');
  });

  it('muestra cuando la cola específica del modo no pudo cargarse', async () => {
    mockLoadQueue.mockResolvedValue([]);
    mockOfflineService.lastQueueError = 'active unit failed';

    await renderCards();

    expect(screen.getByText('active unit failed')).toBeTruthy();
  });

  it('en modo Learn avanzar introduce la tarjeta y crea una programación FSRS', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好')]);
    mockRateCard.mockResolvedValue({ card: card('c1', '你好'), reviewId: 'r1' });

    await renderCards();
    await fireEvent.press(screen.getByText('Aprender'));
    await waitFor(() => expect(mockLoadQueue).toHaveBeenLastCalledWith('recognition', 'd1', 'learn'));
    await fireEvent.press(screen.getByText('Empezar sesión'));
    await fireEvent.press(screen.getByText('Mostrar respuesta'));
    await fireEvent.press(screen.getByText('Bien'));

    expect(mockRateCard).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'c1' }),
      'good',
      expect.any(Number),
    );
    expect(mockRecordEvent).not.toHaveBeenCalled();
  });

  it('en modo Exam no se ofrecen pistas', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好')]);

    await renderCards();
    await fireEvent.press(screen.getByText('Con tiempo'));
    await fireEvent.press(screen.getByText('Empezar sesión'));

    expect(screen.queryByText('Ver una pista')).toBeNull();
  });

  it('en modo Exam la valoración se registra pero no reprograma', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好')]);

    await renderCards();
    await fireEvent.press(screen.getByText('Con tiempo'));
    await fireEvent.press(screen.getByText('Empezar sesión'));
    await fireEvent.press(screen.getByText('Mostrar respuesta'));
    await fireEvent.press(screen.getByText('Bien'));

    expect(mockRateCard).not.toHaveBeenCalled();
    expect(mockRecordEvent).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'exercise_attempted' }),
    );
  });

  it('muestra descripciones contextuales para modo de estudio y habilidad seleccionados', async () => {
    mockLoadQueue.mockResolvedValue([card('c1', '你好')]);

    await renderCards();

    // Default: review mode + recognition skill
    expect(screen.getByText('Repasa lo pendiente con repetición espaciada (FSRS)')).toBeTruthy();
    expect(screen.getByText('Entender: hanzi → significado y pinyin')).toBeTruthy();

    // Change to Learn mode
    await fireEvent.press(screen.getByText('Aprender'));
    expect(screen.getByText('Presenta palabras nuevas con audio, pinyin y guía de trazos')).toBeTruthy();

    // Change to Recall skill
    await fireEvent.press(screen.getByRole('button', { name: 'Recordar' }));
    expect(screen.getByText('Recordar: significado → escribe hanzi y pinyin')).toBeTruthy();

    // Change to Exam mode
    await fireEvent.press(screen.getByText('Con tiempo'));
    expect(screen.getByText('Tarjetas con tiempo y sin pistas para medir lo que recuerdas. No es el simulacro HSK: ese está en Práctica.')).toBeTruthy();

    // Change to Listening skill
    await fireEvent.press(screen.getByRole('button', { name: 'Escuchar' }));
    expect(screen.getByText('Escuchar: audio → identifica el hanzi')).toBeTruthy();
  });

  describe('con la cola vacía', () => {
    function practiceQueue(cards: unknown[]) {
      mockLoadQueue.mockImplementation(async (_skill: string, _deck: string | null, mode?: string) =>
        mode === 'practice' ? cards : []);
    }

    it('en Repasar ofrece la práctica libre y aprender, no «vuelve mañana»', async () => {
      mockLoadQueue.mockResolvedValue([]);

      await renderCards();

      expect(screen.queryByText(/[Vv]uelve mañana/)).toBeNull();
      expect(screen.getByText('Práctica libre')).toBeTruthy();
      expect(screen.getByText('Aprender palabras nuevas')).toBeTruthy();
    });

    it('la práctica libre pide su cola y califica sin tocar el calendario', async () => {
      practiceQueue([card('c1', '你好')]);

      await renderCards();
      await fireEvent.press(screen.getByText('Práctica libre'));

      expect(mockLoadQueue).toHaveBeenCalledWith('recognition', 'd1', 'practice');
      expect(screen.getByText('Práctica libre: no cambia tu calendario de repasos')).toBeTruthy();
      await fireEvent.press(screen.getByText('Mostrar respuesta'));
      await fireEvent.press(screen.getByText('Bien'));

      expect(mockRateCard).not.toHaveBeenCalled();
      expect(mockRecordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'exercise_attempted',
          payload: expect.objectContaining({ mode: 'practice', grade: 'good', time_ms: null }),
        }),
      );
      expect(screen.getByText('Práctica completada')).toBeTruthy();
      expect(screen.getByText(/Tu calendario de repasos no ha cambiado/)).toBeTruthy();
      expect(screen.getByText('Practicar otra vez')).toBeTruthy();
    });

    it('en la práctica, lo fallado vuelve una vez al final', async () => {
      practiceQueue([card('c1', '你好')]);

      await renderCards();
      await fireEvent.press(screen.getByText('Práctica libre'));
      await fireEvent.press(screen.getByText('Mostrar respuesta'));
      await fireEvent.press(screen.getByText('Otra vez'));

      expect(screen.getByText('2/2')).toBeTruthy();
      await fireEvent.press(screen.getByText('Mostrar respuesta'));
      await fireEvent.press(screen.getByText('Otra vez'));
      expect(screen.getByText('Práctica completada')).toBeTruthy();
    });

    it('la práctica no se guarda para reanudar', async () => {
      practiceQueue([card('c1', '你好'), card('c2', '谢谢')]);

      await renderCards();
      await fireEvent.press(screen.getByText('Práctica libre'));
      await fireEvent.press(screen.getByText('Mostrar respuesta'));
      await fireEvent.press(screen.getByText('Bien'));

      await expect(loadReviewSession()).resolves.toBeNull();
    });

    it('sin nada estudiado, la práctica lo explica en vez de abrir una sesión vacía', async () => {
      practiceQueue([]);

      await renderCards();
      await fireEvent.press(screen.getByText('Práctica libre'));

      expect(screen.getByText(/Aún no has estudiado palabras que practicar/)).toBeTruthy();
      expect(screen.queryByText('Mostrar respuesta')).toBeNull();
    });

    it('en Aprender, con el cupo del día hecho, ofrece aprender 5 más', async () => {
      mockLoadQueue.mockImplementation(async (_s: string, _d: string | null, mode?: string, options?: unknown) =>
        mode === 'learn' && options ? [card('c1', '你好')] : []);

      await renderCards();
      await fireEvent.press(screen.getByText('Aprender'));
      expect(screen.getByText('Ya tienes tus palabras nuevas de hoy')).toBeTruthy();
      await fireEvent.press(screen.getByText('Aprender 5 palabras más'));

      expect(mockLoadQueue).toHaveBeenCalledWith('recognition', 'd1', 'learn', { extraNew: 5 });
      expect(screen.queryByText('Lo de hoy está repasado')).toBeNull();
      expect(screen.getByText('1/1')).toBeTruthy();
    });
  });

  describe('qué dicen los botones al valorar', () => {
    it('en una tarjeta nueva, «Otra vez», «Difícil» y «Bien» vuelven en la sesión; «Fácil» no', async () => {
      mockLoadQueue.mockResolvedValue([card('c1', '你好')]);

      await renderCards();
      await fireEvent.press(screen.getByText('Empezar sesión'));
      await fireEvent.press(screen.getByText('Mostrar respuesta'));

      expect(screen.getAllByText('al final de la sesión')).toHaveLength(3);
      expect(screen.getByText('4 min')).toBeTruthy();
    });

    it('en la práctica libre sólo «Otra vez» vuelve, y no se enseñan intervalos', async () => {
      mockLoadQueue.mockImplementation(async (_s: string, _d: string | null, mode?: string) =>
        mode === 'practice' ? [card('c1', '你好')] : []);

      await renderCards();
      await fireEvent.press(screen.getByText('Práctica libre'));
      await fireEvent.press(screen.getByText('Mostrar respuesta'));

      expect(screen.getAllByText('al final de la sesión')).toHaveLength(1);
      expect(screen.queryByText(/\d min/)).toBeNull();
    });
  });

  // UX-01: «Empezar a aprender» en Hoy abría el selector de Repasos y hacía falta
  // un segundo toque en «Empezar sesión».
  describe('empezar desde Hoy', () => {
    it('abre la primera tarjeta en el modo del paso, sin pasar por el selector', async () => {
      mockSearchParams = { mode: 'learn', start: '1', at: '1' };
      mockLoadQueue.mockImplementation(async (_s: string, _d: string | null, mode?: string) =>
        mode === 'learn' ? [card('c1', '你好'), card('c2', '谢谢')] : []);

      await renderCards();

      await waitFor(() => expect(screen.getByText('1/2')).toBeTruthy());
      expect(screen.getByText('你好')).toBeTruthy();
      expect(screen.queryByText('Empezar sesión')).toBeNull();
    });

    it('si no queda nada que aprender, lo explica y ofrece volver a Hoy', async () => {
      mockSearchParams = { mode: 'learn', start: '1', at: '1' };
      mockLoadQueue.mockResolvedValue([]);

      await renderCards();

      await waitFor(() => expect(screen.getByText('Ya tienes tus palabras nuevas de hoy')).toBeTruthy());
      await fireEvent.press(screen.getByText('Volver a Hoy'));
      expect(mockPush).toHaveBeenCalledWith('/today');
    });
  });

  // UX-02: «Continuar» en Hoy abría Repasos en Repasar / Entender y la sesión
  // guardada se comparaba con esa cola: una de Aprender o Escuchar no encontraba
  // sus tarjetas y se borraba sin decir nada.
  describe('retomar una sesión guardada', () => {
    async function saveListeningLesson() {
      await saveReviewSession({
        session_id: 'saved-learn',
        deck_id: 'd2',
        card_ids: ['c1', 'c2'],
        index: 1,
        mode: 'learn',
        skill: 'listening',
        started_at: Date.now(),
        reviewed: 1,
        stats: { reviewed: 1, correct: 1, again: 0 },
      });
    }

    it('desde Hoy, un toque la retoma con su modo, su habilidad y su mazo', async () => {
      await saveListeningLesson();
      mockSearchParams = { resume: '1', at: '1' };
      mockLoadQueue.mockImplementation(async (skill: string, deck: string | null, mode?: string) =>
        skill === 'listening' && deck === 'd2' && mode === 'learn' ? [card('c2', '谢谢')] : []);

      await renderCards();

      // En Escuchar la tarjeta no enseña el hanzi: se mira el contador de la sesión.
      await waitFor(() => expect(screen.getByText('1/1')).toBeTruthy());
      expect(mockLoadQueue).toHaveBeenCalledWith('listening', 'd2', 'learn');
      await act(async () => {});
      expect(screen.queryByText('Empezar sesión')).toBeNull();
      expect(screen.getByText('1/1')).toBeTruthy();
    });

    // En Aprender, «Bien» deja la tarjeta para el final de la sesión. Al retomar,
    // la cola de Aprender ya no la traía (ya no es nueva) y la sesión perdía esa
    // vuelta: el aviso decía 10 tarjetas y la sesión tenía 9.
    it('conserva las tarjetas que la sesión dejó para el final, aunque ya no sean nuevas', async () => {
      await saveReviewSession({
        session_id: 'saved-learn',
        deck_id: null,
        card_ids: ['c1', 'c2', 'c1'],
        index: 1,
        mode: 'learn',
        skill: 'recognition',
        started_at: Date.now(),
        reviewed: 1,
        stats: { reviewed: 1, correct: 1, again: 0 },
      });
      mockSearchParams = { resume: '1', at: '1' };
      mockLoadQueue.mockResolvedValue([card('c2', '谢谢')]);
      mockLoadCachedCards.mockResolvedValue([card('c1', '你好')]);

      await renderCards();

      await waitFor(() => expect(screen.getByText('谢谢')).toBeTruthy());
      expect(screen.getByText('2/3')).toBeTruthy();
      expect(mockLoadCachedCards).toHaveBeenCalledWith(['c1']);
    });

    it('si solo quedan tarjetas ya calificadas, tampoco se retoma', async () => {
      await saveListeningLesson();
      mockLoadQueue.mockResolvedValue([]);
      mockLoadCachedCards.mockResolvedValue([card('c1', '你好')]);

      await renderCards();
      await fireEvent.press(screen.getByText('Continuar'));

      await waitFor(() => expect(screen.getByText(/ya no se puede retomar/)).toBeTruthy());
    });

    it('si ya no se puede retomar, lo dice en vez de borrarla en silencio', async () => {
      await saveListeningLesson();
      mockLoadQueue.mockResolvedValue([]);

      await renderCards();
      await fireEvent.press(screen.getByText('Continuar'));

      await waitFor(() => expect(screen.getByText(/ya no se puede retomar/)).toBeTruthy());
      await expect(loadReviewSession()).resolves.toBeNull();
    });
  });

  // UX-07: la ✕ borraba la sesión sin avisar.
  describe('cerrar a mitad de sesión', () => {
    let alert: jest.SpyInstance;
    beforeEach(() => {
      alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    });
    afterEach(() => alert.mockRestore());

    async function closeAfterOneCard() {
      mockLoadQueue.mockResolvedValue([card('c1', '你好'), card('c2', '谢谢')]);
      mockRateCard.mockResolvedValue({ card: card('c1', '你好'), reviewId: 'r1' });
      await renderCards();
      await fireEvent.press(screen.getByText('Empezar sesión'));
      await fireEvent.press(screen.getByText('Mostrar respuesta'));
      await fireEvent.press(screen.getByText('Bien'));
      await fireEvent.press(screen.getByLabelText('Cerrar la sesión de repaso'));
      return alert.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[] | undefined;
    }

    it('pregunta si guardar o descartar, y «Guardar y salir» la deja para retomarla', async () => {
      const buttons = await closeAfterOneCard();

      expect(buttons?.map((button) => button.text)).toEqual(['Seguir', 'Guardar y salir', 'Descartar la sesión']);
      await act(async () => {
        buttons?.[1].onPress?.();
      });

      await waitFor(() => expect(screen.getByText('Continuar')).toBeTruthy());
      await expect(loadReviewSession()).resolves.toMatchObject({ index: 1 });
    });

    it('«Descartar la sesión» la borra', async () => {
      const buttons = await closeAfterOneCard();
      expect(buttons?.[2]?.text).toBe('Descartar la sesión');
      await act(async () => {
        buttons?.[2].onPress?.();
      });

      await waitFor(() => expect(screen.getByText('Empezar sesión')).toBeTruthy());
      await expect(loadReviewSession()).resolves.toBeNull();
    });

    it('en la primera tarjeta, sin nada hecho, sale sin preguntar', async () => {
      mockLoadQueue.mockResolvedValue([card('c1', '你好'), card('c2', '谢谢')]);
      await renderCards();
      await fireEvent.press(screen.getByText('Empezar sesión'));
      await fireEvent.press(screen.getByLabelText('Cerrar la sesión de repaso'));

      expect(alert).not.toHaveBeenCalled();
      expect(screen.getByText('Empezar sesión')).toBeTruthy();
    });
  });

  // UX-05: «Repasar este mazo» filtraba la cola sin decirlo: el recuento parecía
  // el del día y no había cómo quitar el filtro ni volver al mazo sin terminar.
  describe('estudiar un mazo', () => {
    it('dice qué mazo se estudia, deja pasar a todos y volver al mazo', async () => {
      mockSearchParams = { deckId: 'd1', deckName: 'HSK 1' };
      mockLoadQueue.mockResolvedValue([card('c1', '你好')]);

      await renderCards();

      expect(screen.getByText('Solo el mazo «HSK 1»')).toBeTruthy();
      await fireEvent.press(screen.getByText('Todos los mazos'));
      expect(mockSetParams).toHaveBeenCalledWith({ deckId: undefined, deckName: undefined });

      await fireEvent.press(screen.getByText('Volver al mazo'));
      expect(mockPush).toHaveBeenCalledWith('/library/decks/d1', { withAnchor: true });
    });

    it('sin mazo no enseña ningún filtro', async () => {
      mockSearchParams = {};
      mockLoadQueue.mockResolvedValue([card('c1', '你好')]);

      await renderCards();

      expect(screen.queryByText('Todos los mazos')).toBeNull();
    });
  });
});
