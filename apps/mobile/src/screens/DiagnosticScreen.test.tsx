import { act, fireEvent, render, screen } from '@testing-library/react-native';
import DiagnosticScreen from './DiagnosticScreen';

const mockGetWords = jest.fn();
const mockSubmitDiagnostic = jest.fn();
const mockCreateStudyPlan = jest.fn();
const mockGetSettings = jest.fn();

jest.mock('../lib/data', () => ({
  getData: () => ({
    words: { getWords: (params: unknown) => mockGetWords(params) },
    flashcards: {
      submitDiagnostic: (results: unknown) => mockSubmitDiagnostic(results),
      createStudyPlan: (levels: number[]) => mockCreateStudyPlan(levels),
    },
    settings: { getSettings: () => mockGetSettings() },
  }),
}));

jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn() }) }));

async function renderDiagnostic() {
  await act(async () => {
    await render(<DiagnosticScreen />);
  });
}

describe('DiagnosticScreen', () => {
  beforeEach(() => {
    mockGetWords.mockReset();
    mockGetSettings.mockReset().mockResolvedValue({ current_level: 3 });
    mockSubmitDiagnostic.mockReset().mockResolvedValue({ suspended: 1, queued: 1 });
    mockCreateStudyPlan.mockReset().mockResolvedValue({ deck_id: 'd1', scope_size: 504 });
    mockGetWords.mockImplementation(({ level, page = 1 }: { level: number; page?: number }) =>
      Promise.resolve({
        items: [{
          id: level * 1000 + page,
          hanzi: `字${level}-${page}`,
          pinyin: 'zì',
          meaning_es: 'carácter',
          hsk_level: level,
        }],
        total: 300,
      }),
    );
  });

  it('crea el plan del nivel actual antes de preguntar nada', async () => {
    await renderDiagnostic();

    expect(mockCreateStudyPlan).toHaveBeenCalledWith([3]);
  });

  it('sin ajustes legibles, crea el plan de HSK 1', async () => {
    mockGetSettings.mockRejectedValue(new Error('sin red'));
    await renderDiagnostic();

    expect(mockCreateStudyPlan).toHaveBeenCalledWith([1]);
  });

  it('manda lo reconocido y lo no reconocido con su marca', async () => {
    await renderDiagnostic();

    await fireEvent.press(screen.getByText('Ya la sé'));
    await fireEvent.press(screen.getByText('No la sé'));
    await fireEvent.press(screen.getByText('Saltar'));

    expect(mockSubmitDiagnostic).toHaveBeenCalledWith([
      { word_id: 1026, known: true },
      { word_id: 1076, known: false },
    ]);
  });

  it('se puede saltar sin marcar nada', async () => {
    await renderDiagnostic();

    await fireEvent.press(screen.getByText('Saltar'));

    expect(mockSubmitDiagnostic).toHaveBeenCalledWith([]);
  });

  it('empieza por seis palabras de HSK 1 repartidas por frecuencia (Plan 16)', async () => {
    await renderDiagnostic();

    expect(mockGetWords).toHaveBeenCalledWith({ level: 1, page: 1, page_size: 1 });
    for (const page of [26, 76, 126, 176, 226, 276]) {
      expect(mockGetWords).toHaveBeenCalledWith({ level: 1, page, page_size: 1 });
    }
    expect(mockGetWords).not.toHaveBeenCalledWith(expect.objectContaining({ level: 2 }));
  });
});
