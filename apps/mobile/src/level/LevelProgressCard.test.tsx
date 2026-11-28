import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { LevelProgressCard } from './LevelProgressCard';

const mockGetOverview = jest.fn();
const mockAddLevelDeck = jest.fn();

jest.mock('../lib/data', () => ({
  getData: () => ({
    level: {
      getOverview: () => mockGetOverview(),
      addLevelDeck: (level: number) => mockAddLevelDeck(level),
    },
  }),
}));

function overview(overrides: Record<string, unknown> = {}) {
  return {
    current_level: 1,
    mastery: { level: 1, total_words: 300, settled_words: 120, introduced_words: 200, total_grammar: 49, seen_grammar: 20 },
    status: { ready: false, words_needed: 120, grammar_needed: 29, words_target: 240 },
    next_level: 2,
    next_deck_added: false,
    exam: null,
    pace: null,
    ...overrides,
  };
}

async function renderCard() {
  await act(async () => {
    await render(<LevelProgressCard />);
  });
}

describe('LevelProgressCard', () => {
  beforeEach(() => {
    mockGetOverview.mockReset();
    mockAddLevelDeck.mockReset();
  });

  it('enseña lo dominado del nivel actual y lo que falta para el siguiente', async () => {
    mockGetOverview.mockResolvedValue(overview());
    await renderCard();

    expect(screen.getByText('Tu nivel: HSK 1')).toBeTruthy();
    expect(screen.getByText('Palabras asentadas: 120 de 300')).toBeTruthy();
    expect(screen.getByText('Gramática vista: 20 de 49')).toBeTruthy();
    expect(screen.getByText('Para pasar a HSK 2 te faltan 120 palabras asentadas y 29 puntos de gramática.')).toBeTruthy();
    expect(screen.getByText(
      'Subes de nivel con el 80 % de las palabras asentadas y toda la gramática vista.',
    )).toBeTruthy();
  });

  it('con sólo la gramática pendiente, no habla de palabras', async () => {
    mockGetOverview.mockResolvedValue(overview({
      status: { ready: false, words_needed: 0, grammar_needed: 1, words_target: 240 },
    }));
    await renderCard();
    expect(screen.getByText('Para pasar a HSK 2 te falta 1 punto de gramática.')).toBeTruthy();
  });

  it('en el último nivel, sin dominarlo, dice lo que falta para dominarlo y no ofrece mazo', async () => {
    mockGetOverview.mockResolvedValue(overview({
      current_level: 3,
      next_level: null,
      status: { ready: false, words_needed: 399, grammar_needed: 57, words_target: 405 },
    }));
    await renderCard();
    expect(screen.queryByText(/Has llegado al último nivel/)).toBeNull();
    expect(screen.getByText(
      'HSK 3 es el último nivel de la app. Para dominarlo te faltan 399 palabras asentadas y 57 puntos de gramática.',
    )).toBeTruthy();
    expect(screen.queryByText(/Añadir ya el mazo/)).toBeNull();
  });

  it('en el último nivel, dominado, lo celebra', async () => {
    mockGetOverview.mockResolvedValue(overview({
      current_level: 3,
      next_level: null,
      status: { ready: true, words_needed: 0, grammar_needed: 0, words_target: 405 },
    }));
    await renderCard();
    expect(screen.getByText('Has dominado HSK 3, el último nivel de la app.')).toBeTruthy();
  });

  it('con examen enseña la preparación para ese nivel', async () => {
    mockGetOverview.mockResolvedValue(overview({
      exam: { exam_level: 3, exam_date: '2026-12-19', settled_words: 250, total_words: 1009, seen_grammar: 50, total_grammar: 165, percent: 25 },
    }));
    await renderCard();
    expect(screen.getByText('Examen de HSK 3 · 19 de diciembre de 2026: preparado al 25 %')).toBeTruthy();
    expect(screen.getByText('Palabras de HSK 1 a 3 asentadas: 250 de 1009 · gramática vista: 50 de 165')).toBeTruthy();
  });

  it('«Añadir ya el mazo de HSK 2» lo añade y lo dice', async () => {
    mockGetOverview.mockResolvedValue(overview());
    mockAddLevelDeck.mockResolvedValue({ deck_id: 'd2', created: true });
    await renderCard();

    await act(async () => {
      fireEvent.press(screen.getByText('Añadir ya el mazo de HSK 2'));
    });
    expect(mockAddLevelDeck).toHaveBeenCalledWith(2);
    expect(screen.getByText('Ya tienes el mazo de HSK 2')).toBeTruthy();
    expect(screen.queryByText('Añadir ya el mazo de HSK 2')).toBeNull();
  });

  it('con el mazo siguiente ya añadido no ofrece el botón', async () => {
    mockGetOverview.mockResolvedValue(overview({ next_deck_added: true }));
    await renderCard();
    expect(screen.getByText('Ya tienes el mazo de HSK 2')).toBeTruthy();
    expect(screen.queryByText('Añadir ya el mazo de HSK 2')).toBeNull();
  });

  it('si no carga, no enseña cifras inventadas', async () => {
    mockGetOverview.mockRejectedValue(new Error('sin red'));
    await renderCard();
    expect(screen.getByText('No se pudo cargar tu nivel.')).toBeTruthy();
    expect(screen.queryByText(/Tu nivel: HSK/)).toBeNull();
  });
});
