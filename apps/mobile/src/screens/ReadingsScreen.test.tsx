import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ReadingsScreen } from './ReadingsScreen';

const mockGetReadings = jest.fn();
const mockGetSettings = jest.fn();
const mockPush = jest.fn();
let mockFocus: (() => void) | null = null;

jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return {
    useRouter: () => ({ push: mockPush }),
    // Como el de verdad: se ejecuta al enfocarse la pantalla; el test lo repite
    // para simular la vuelta desde el lector.
    useFocusEffect: (effect: () => void) => {
      mockFocus = effect;
      useEffect(effect, [effect]);
    },
  };
});

jest.mock('../lib/data', () => ({
  getData: () => ({
    readings: {
      getReadings: (...args: unknown[]) => mockGetReadings(...args),
    },
    settings: {
      getSettings: (...args: unknown[]) => mockGetSettings(...args),
    },
  }),
}));

describe('ReadingsScreen', () => {
  beforeEach(() => {
    mockGetReadings.mockReset();
    mockGetSettings.mockReset();
    mockGetSettings.mockResolvedValue({ current_level: 2 });
    mockPush.mockReset();
    mockFocus = null;
  });

  // Con la raíz en pila, la lista sigue montada mientras se lee: al volver del
  // lector tiene que pedir otra vez el progreso («Leída», «Por la frase N»).
  it('al volver del lector vuelve a pedir las lecturas', async () => {
    mockGetSettings.mockResolvedValue({ current_level: 2 });
    mockGetReadings.mockResolvedValue([]);
    await render(<ReadingsScreen />);
    await waitFor(() => expect(mockGetReadings).toHaveBeenCalled());
    // UX-06: una flecha visible sube al índice de la sección.
    expect(await screen.findByRole('button', { name: 'Volver a Práctica' })).toBeTruthy();
    const before = mockGetReadings.mock.calls.length;

    mockFocus?.();

    await waitFor(() => expect(mockGetReadings).toHaveBeenCalledTimes(before + 1));
  });

  // Se abría siempre en HSK 2, también para quien empieza en HSK 1.
  it('abre en el nivel actual de la persona', async () => {
    mockGetSettings.mockResolvedValue({ current_level: 1 });
    mockGetReadings.mockResolvedValue([]);

    const view = await render(<ReadingsScreen />);

    await waitFor(() => expect(mockGetReadings).toHaveBeenLastCalledWith(expect.objectContaining({ level: 1 })));
    expect(view.getByLabelText('HSK 1').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
  });

  it('si los ajustes no cargan, se queda en HSK 2', async () => {
    mockGetSettings.mockRejectedValue(new Error('Failed to fetch'));
    mockGetReadings.mockResolvedValue([]);

    const view = await render(<ReadingsScreen />);

    await waitFor(() => expect(mockGetReadings).toHaveBeenCalled());
    expect(view.getByLabelText('HSK 2').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
  });

  it('filters the catalog and opens an existing reading', async () => {
    mockGetReadings.mockResolvedValue([
        {
          id: 'reading-1',
          slug: 'reading-1',
          title: 'Ordering tea',
          hsk_level: 1,
          format: 'short_text',
          topic: 'compras',
          series: 'mercado',
          series_index: 1,
          audio_kind: 'tts',
          audio_url: null,
        },
      ],
    );

    const view = await render(<ReadingsScreen />);

    await waitFor(() => expect(view.getByText('Ordering tea')).toBeTruthy());
    await fireEvent.press(view.getByRole('button', { name: 'Ordering tea' }));
    expect(mockPush).toHaveBeenLastCalledWith('/reading/reading-1');

    await fireEvent.press(view.getByRole('button', { name: 'HSK 2' }));
    await fireEvent.press(view.getByRole('button', { name: 'compras' }));
    await waitFor(() => expect(mockGetReadings).toHaveBeenLastCalledWith({
      level: 2,
      topic: 'compras',
    }));
    expect(view.queryByRole('button', { name: 'Generate reading' })).toBeNull();
  });

  it('muestra cobertura y estado de progreso sin ocultar lecturas difíciles', async () => {
    mockGetReadings.mockResolvedValue([
      {
        id: 'reading-1',
        slug: 'reading-1',
        title: 'Una lectura difícil',
        hsk_level: 2,
        format: 'short_text',
        topic: 'compras',
        series: null,
        series_index: null,
        audio_kind: 'tts',
        audio_url: null,
        coverage: { ratio: 0.5, known_count: 1, unknown_count: 1 },
        progress: { reading_slug: 'reading-1', bookmarked: true, last_sentence: 2, finished_at: null, updated_at: '2026-09-05T00:00:00Z' },
      },
    ]);

    const view = await render(<ReadingsScreen />);

    await waitFor(() => expect(view.getByText('50% conocido · 1 sin conocer')).toBeTruthy());
    expect(view.getByText('Difícil')).toBeTruthy();
    expect(view.getByText('Empezada')).toBeTruthy();
    expect(view.getByText('Marcada')).toBeTruthy();
  });

  it('distingue una cobertura confortable de una cobertura casi completa', async () => {
    mockGetReadings.mockResolvedValue([
      {
        id: 'reading-1', slug: 'reading-1', title: 'Confortable', hsk_level: 2,
        format: 'short_text', topic: 'compras', series: null, series_index: null,
        audio_kind: 'tts', audio_url: null,
        coverage: { ratio: 0.93, known_count: 93, unknown_count: 7 },
      },
      {
        id: 'reading-2', slug: 'reading-2', title: 'Casi completa', hsk_level: 2,
        format: 'short_text', topic: 'compras', series: null, series_index: null,
        audio_kind: 'tts', audio_url: null,
        coverage: { ratio: 0.99, known_count: 99, unknown_count: 1 },
      },
    ]);

    const view = await render(<ReadingsScreen />);

    await waitFor(() => expect(view.getByText('Casi completa')).toBeTruthy());
    expect(view.getByText('Cómoda')).toBeTruthy();
    expect(view.getByText('Fácil')).toBeTruthy();
  });

  it('enseña el título de la lectura en español bajo el chino', async () => {
    mockGetReadings.mockResolvedValue([
      {
        id: 'home-01-morning', slug: 'home-01-morning', title: '奶奶来了', title_es: 'Viene la abuela',
        hsk_level: 1, format: 'short_text', topic: 'casa', series: null, series_index: null,
        audio_kind: 'tts', audio_url: null,
      },
    ]);
    const view = await render(<ReadingsScreen />);
    await waitFor(() => expect(view.getByText('Viene la abuela')).toBeTruthy());
    expect(view.getByText('奶奶来了')).toBeTruthy();
    expect(view.getByRole('button', { name: '奶奶来了 · Viene la abuela' })).toBeTruthy();
  });

  // Hay lecturas de HSK 1 (para empezar) y de HSK 3, no sólo de HSK 2.
  it('ofrece lecturas de HSK 1, 2 y 3', async () => {
    mockGetReadings.mockResolvedValue([]);
    const view = await render(<ReadingsScreen />);

    await waitFor(() => expect(mockGetReadings).toHaveBeenCalled());
    for (const level of ['HSK 1', 'HSK 2', 'HSK 3']) {
      expect(view.getByRole('button', { name: level })).toBeTruthy();
    }
    await fireEvent.press(view.getByRole('button', { name: 'HSK 1' }));
    await waitFor(() => expect(mockGetReadings).toHaveBeenLastCalledWith(expect.objectContaining({ level: 1 })));
  });

  // Faltaban trabajo, eventos y comunicación: 15 lecturas de HSK 2 no se podían filtrar.
  it('ofrece un filtro para cada uno de los nueve temas', async () => {
    mockGetReadings.mockResolvedValue([]);
    const view = await render(<ReadingsScreen />);
    await waitFor(() => expect(mockGetReadings).toHaveBeenCalled());

    for (const topic of ['vida diaria', 'estudio', 'trabajo', 'eventos', 'lugares', 'compras', 'salud', 'ocio', 'comunicación']) {
      expect(view.getByRole('button', { name: topic })).toBeTruthy();
    }
    await fireEvent.press(view.getByRole('button', { name: 'comunicación' }));
    await waitFor(() => expect(mockGetReadings).toHaveBeenLastCalledWith(
      expect.objectContaining({ topic: 'comunicación interpersonal' }),
    ));
  });
});
