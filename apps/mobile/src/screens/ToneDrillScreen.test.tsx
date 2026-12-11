import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ToneDrillScreen } from './ToneDrillScreen';

const mockGetSettings = jest.fn();
const mockGetWords = jest.fn();
const mockSpeak = jest.fn();
const mockBack = jest.fn();
const mockParams: { focus?: string } = {};

jest.mock('../lib/data', () => ({
  getData: () => ({
    settings: { getSettings: (...args: unknown[]) => mockGetSettings(...args) },
    words: { getWords: (...args: unknown[]) => mockGetWords(...args) },
  }),
}));

jest.mock('../audio/useSpeech', () => ({
  useSpeech: () => ({ speak: mockSpeak, stop: jest.fn() }),
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, canGoBack: () => true, replace: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));

function word(id: number, hanzi: string, pinyin: string, meaning_es: string) {
  return { id, hanzi, pinyin, meaning_es, meaning_en: '' };
}

async function renderDrill() {
  await act(async () => {
    render(<ToneDrillScreen />);
  });
}

describe('ToneDrillScreen', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    mockGetSettings.mockReset().mockResolvedValue({ current_level: 2 });
    mockSpeak.mockReset();
    mockBack.mockReset();
    delete mockParams.focus;
    // Sólo 茶 (2) y 地图 (4-2) sirven: 你好 es 3-3 y 爸爸 lleva tono neutro.
    mockGetWords.mockReset().mockImplementation(({ page }: { page: number }) =>
      Promise.resolve({
        items:
          page === 1
            ? [word(1, '茶', 'chá', 'té'), word(2, '地图', 'dìtú', 'mapa'), word(3, '你好', 'nǐhǎo', 'hola'), word(4, '爸爸', 'bàba', 'papá')]
            : [],
      }),
    );
  });

  it('carga el nivel entero, no sólo las primeras páginas', async () => {
    const words = mockGetWords.getMockImplementation()!;
    mockGetWords.mockImplementation((params: { page: number }) =>
      Promise.resolve(words(params)).then((page: object) => ({ ...page, total: 120 })),
    );
    render(<ToneDrillScreen />);
    // Nivel actual y anterior, 120 palabras cada uno: tres páginas de 50 por nivel.
    await waitFor(() => expect(mockGetWords).toHaveBeenCalledTimes(6));
    const pages = mockGetWords.mock.calls.map(([params]) => (params as { page: number }).page).sort();
    expect(pages).toEqual([1, 1, 2, 2, 3, 3]);
  });

  it('con ?focus=4 empieza directamente la ronda de ese tono', async () => {
    mockParams.focus = '4';
    await renderDrill();
    await waitFor(() => expect(screen.getByText('Ronda del 4.º tono')).toBeTruthy());
  });

  it('si la carga falla, «Reintentar» mantiene el tono pedido', async () => {
    mockParams.focus = '4';
    const words = mockGetWords.getMockImplementation()!;
    mockGetWords.mockImplementation(() => Promise.reject(new Error('sin red')));
    await renderDrill();
    await waitFor(() => expect(screen.getByText('Reintentar')).toBeTruthy());

    mockGetWords.mockImplementation(words);
    await act(async () => {
      fireEvent.press(screen.getByText('Reintentar'));
    });
    await waitFor(() => expect(screen.getByText('Ronda del 4.º tono')).toBeTruthy());
  });

  it('pide palabras del nivel actual y del anterior', async () => {
    await renderDrill();
    await waitFor(() => expect(screen.getByText('¿Qué tono oyes?')).toBeTruthy());
    const levels = mockGetWords.mock.calls.map(([params]) => params.level);
    expect(new Set(levels)).toEqual(new Set([2, 1]));
  });

  it('hace sonar la palabra sin enseñarla y corrige el tono', async () => {
    await renderDrill();
    await waitFor(() => expect(screen.getByText('¿Qué tono oyes?')).toBeTruthy());
    expect(mockSpeak).toHaveBeenCalledWith('茶', 0.7);
    expect(screen.queryByText('茶')).toBeNull();

    await fireEvent.press(screen.getByLabelText('3.er tono, baja'));
    await fireEvent.press(screen.getByText('Comprobar'));

    expect(screen.getByText('Era 2.º tono')).toBeTruthy();
    expect(screen.getByText('茶')).toBeTruthy();
    expect(screen.getByText('chá')).toBeTruthy();
  });

  it('en las parejas pide un tono por sílaba y al final dice qué se confunde', async () => {
    await renderDrill();
    await waitFor(() => expect(screen.getByText('¿Qué tono oyes?')).toBeTruthy());

    await fireEvent.press(screen.getByLabelText('2.º tono, sube'));
    await fireEvent.press(screen.getByText('Comprobar'));
    expect(screen.getByText('¡Bien!')).toBeTruthy();
    await fireEvent.press(screen.getByText('Siguiente'));

    expect(screen.getByText('¿Qué tonos oyes? Uno por sílaba.')).toBeTruthy();
    expect(mockSpeak).toHaveBeenLastCalledWith('地图', 0.7);
    // Comprobar sigue desactivado hasta elegir las dos sílabas.
    await fireEvent.press(screen.getByLabelText('4.º tono, cae, sílaba 1'));
    await fireEvent.press(screen.getByText('Comprobar'));
    expect(screen.queryByText('Ver resultado')).toBeNull();

    await fireEvent.press(screen.getByLabelText('3.er tono, baja, sílaba 2'));
    await fireEvent.press(screen.getByText('Comprobar'));
    expect(screen.getByText('Era 4.º tono + 2.º tono')).toBeTruthy();
    await fireEvent.press(screen.getByText('Ver resultado'));

    expect(screen.getByText('1 de 2')).toBeTruthy();
    expect(screen.getByText('Suena el 2.º tono y eliges el 3.er tono.')).toBeTruthy();
    expect(screen.getByLabelText('2.º tono: 1 de 2')).toBeTruthy();

    // El tono más flojo tiene su propia ronda.
    await fireEvent.press(screen.getByText('Entrenar el 2.º tono'));
    await waitFor(() => expect(screen.getByText('¿Qué tono oyes?')).toBeTruthy());
    expect(screen.getByText('Ronda del 2.º tono')).toBeTruthy();
    expect(screen.getByText('1/2')).toBeTruthy();
  });

  it('al final deja repetir sólo las palabras falladas', async () => {
    await renderDrill();
    await waitFor(() => expect(screen.getByText('¿Qué tono oyes?')).toBeTruthy());

    await fireEvent.press(screen.getByLabelText('2.º tono, sube'));
    await fireEvent.press(screen.getByText('Comprobar'));
    await fireEvent.press(screen.getByText('Siguiente'));
    await fireEvent.press(screen.getByLabelText('1.er tono, alto y plano, sílaba 1'));
    await fireEvent.press(screen.getByLabelText('2.º tono, sube, sílaba 2'));
    await fireEvent.press(screen.getByText('Comprobar'));
    await fireEvent.press(screen.getByText('Ver resultado'));

    await fireEvent.press(screen.getByText('Repetir la que fallaste'));
    expect(screen.getByText('¿Qué tonos oyes? Uno por sílaba.')).toBeTruthy();
    expect(screen.getByText('1/1')).toBeTruthy();
    expect(mockSpeak).toHaveBeenLastCalledWith('地图', 0.7);

    // La repetición no cuenta como otra ronda en el histórico.
    await fireEvent.press(screen.getByLabelText('4.º tono, cae, sílaba 1'));
    await fireEvent.press(screen.getByLabelText('2.º tono, sube, sílaba 2'));
    await fireEvent.press(screen.getByText('Comprobar'));
    await fireEvent.press(screen.getByText('Ver resultado'));
    await waitFor(() => expect(screen.getByText('Terminar')).toBeTruthy());
    const stored = JSON.parse((await AsyncStorage.getItem('hanyu.tones.history.v1')) ?? '[]');
    expect(stored).toHaveLength(1);
  });

  it('guarda cada ronda y, desde la segunda, enseña el acumulado por tono', async () => {
    await renderDrill();
    await waitFor(() => expect(screen.getByText('¿Qué tono oyes?')).toBeTruthy());

    async function playRound() {
      await fireEvent.press(screen.getByLabelText('2.º tono, sube'));
      await fireEvent.press(screen.getByText('Comprobar'));
      await fireEvent.press(screen.getByText('Siguiente'));
      await fireEvent.press(screen.getByLabelText('4.º tono, cae, sílaba 1'));
      await fireEvent.press(screen.getByLabelText('2.º tono, sube, sílaba 2'));
      await fireEvent.press(screen.getByText('Comprobar'));
      await fireEvent.press(screen.getByText('Ver resultado'));
    }

    await playRound();
    await waitFor(() => expect(screen.getByText('2 de 2')).toBeTruthy());
    expect(screen.queryByText(/rondas$/)).toBeNull();

    await fireEvent.press(screen.getByText('Otra ronda'));
    await waitFor(() => expect(screen.getByText('¿Qué tono oyes?')).toBeTruthy());
    await playRound();

    await waitFor(() => expect(screen.getByText('En tus 2 rondas')).toBeTruthy());
    expect(screen.getByText('2.º 100 % · 4.º 100 %')).toBeTruthy();
  });

  it('las sílabas de referencia suenan al tocarlas', async () => {
    await renderDrill();
    await waitFor(() => expect(screen.getByText('¿Qué tono oyes?')).toBeTruthy());
    await fireEvent.press(screen.getByLabelText('Escuchar mǎ, 3.er tono'));
    expect(mockSpeak).toHaveBeenLastCalledWith('马', 0.6);
  });

  it('sin palabras válidas lo dice en vez de quedarse en blanco', async () => {
    mockGetWords.mockResolvedValue({ items: [word(3, '你好', 'nǐhǎo', 'hola')] });
    await renderDrill();
    await waitFor(() =>
      expect(screen.getByText('No hay palabras para entrenar los tonos en tu nivel.')).toBeTruthy(),
    );
  });
});
