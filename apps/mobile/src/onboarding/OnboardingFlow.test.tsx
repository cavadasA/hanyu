import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { OnboardingFlow } from './OnboardingFlow';

const mockGetWords = jest.fn();
const mockSubmitDiagnostic = jest.fn();
const mockCreateStudyPlan = jest.fn();
const mockUpdateSettings = jest.fn();
const mockMarkOnboarded = jest.fn();
const mockReplace = jest.fn();

jest.mock('../lib/data', () => ({
  getData: () => ({
    words: { getWords: (params: unknown) => mockGetWords(params) },
    flashcards: {
      submitDiagnostic: (results: unknown) => mockSubmitDiagnostic(results),
      createStudyPlan: (levels: number[]) => mockCreateStudyPlan(levels),
    },
    settings: { updateSettings: (input: unknown) => mockUpdateSettings(input) },
  }),
}));

jest.mock('../session/SessionProvider', () => ({
  useSession: () => ({ markOnboarded: () => mockMarkOnboarded() }),
}));

jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));

const today = new Date(2026, 10, 26);

async function renderFlow() {
  await act(async () => {
    await render(<OnboardingFlow today={today} />);
  });
}

async function press(label: string) {
  await act(async () => {
    fireEvent.press(screen.getByText(label));
  });
}

describe('OnboardingFlow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCreateStudyPlan.mockResolvedValue({ deck_id: 'd1', scope_size: 503 });
    mockUpdateSettings.mockResolvedValue({});
    mockSubmitDiagnostic.mockResolvedValue({ suspended: 1, queued: 0 });
    mockGetWords.mockImplementation(({ level }: { level: number }) =>
      Promise.resolve({ items: [{ id: level, hanzi: level === 1 ? '你' : '面', pinyin: '', hsk_level: level }] }),
    );
  });

  it('en tres pasos y sin diagnóstico, crea el plan, lo marca hecho y abre Hoy', async () => {
    await renderFlow();
    expect(screen.getByText('Paso 1 de 3')).toBeTruthy();
    await press('Continuar');

    expect(screen.getByText('Paso 2 de 3')).toBeTruthy();
    await press('Empiezo de cero');
    await press('Aún no tengo fecha');
    await press('Continuar');

    expect(screen.getByText('Paso 3 de 3')).toBeTruthy();
    await press('Empezar a estudiar');

    expect(mockCreateStudyPlan).toHaveBeenCalledWith([1, 2]);
    expect(mockSubmitDiagnostic).not.toHaveBeenCalled();
    expect(mockUpdateSettings).toHaveBeenCalledWith({ exam_date: null, onboarding_completed: true });
    expect(mockMarkOnboarded).toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith('/today');
  });

  it('guarda la fecha del examen elegida en el calendario', async () => {
    await renderFlow();
    await press('Continuar');
    await press('Algo de HSK 1');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Mes siguiente' }));
    });
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: '17 de diciembre de 2026' }));
    });
    await press('Continuar');
    await press('Empezar sin diagnóstico');

    expect(mockUpdateSettings).toHaveBeenCalledWith({ exam_date: '2026-12-17', onboarding_completed: true });
  });

  it('«Atrás» vuelve al paso anterior conservando lo elegido', async () => {
    await renderFlow();
    await press('Continuar');
    await press('Ya sé HSK 1');
    await press('Aún no tengo fecha');
    await press('Continuar');
    await press('Atrás');

    expect(screen.getByText('Paso 2 de 3')).toBeTruthy();
    await press('Atrás');
    expect(screen.getByText('Paso 1 de 3')).toBeTruthy();
    expect(screen.queryByText('Atrás')).toBeNull();
  });

  it('no deja continuar sin nivel ni fecha', async () => {
    await renderFlow();
    await press('Continuar');
    await press('Continuar');

    expect(screen.getByText('Paso 2 de 3')).toBeTruthy();
  });

  it('con HSK 1 sabido propone el diagnóstico y manda lo que reconoce', async () => {
    await renderFlow();
    await press('Continuar');
    await press('Ya sé HSK 1');
    await press('Aún no tengo fecha');
    await press('Continuar');

    expect(screen.getByText('Empezar sin diagnóstico')).toBeTruthy();
    await press('Hacer el diagnóstico');
    await press('Ya la sé');
    await press('No la sé');

    expect(mockSubmitDiagnostic).toHaveBeenCalledWith([
      { word_id: 1, known: true },
      { word_id: 2, known: false },
    ]);
    expect(mockReplace).toHaveBeenCalledWith('/today');
  });

  it('pulsar dos veces al final no crea dos planes', async () => {
    let resolvePlan: (value: unknown) => void = () => undefined;
    mockCreateStudyPlan.mockImplementation(() => new Promise((resolve) => { resolvePlan = resolve; }));

    await renderFlow();
    await press('Continuar');
    await press('Empiezo de cero');
    await press('Aún no tengo fecha');
    await press('Continuar');
    await press('Empezar a estudiar');
    await press('Empezar a estudiar');
    await act(async () => resolvePlan({ deck_id: 'd1', scope_size: 503 }));

    expect(mockCreateStudyPlan).toHaveBeenCalledTimes(1);
  });
});
