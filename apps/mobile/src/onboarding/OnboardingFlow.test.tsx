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
    mockCreateStudyPlan.mockResolvedValue({ deck_id: 'd1', scope_size: 300 });
    mockUpdateSettings.mockResolvedValue({});
    mockSubmitDiagnostic.mockResolvedValue({ suspended: 1, queued: 0 });
    mockGetWords.mockImplementation(({ level }: { level: number }) =>
      Promise.resolve({ items: [{ id: level, hanzi: level === 1 ? '你' : '面', pinyin: '', hsk_level: level }] }),
    );
  });

  it('de cero y para aprender: crea el plan de HSK 1, guarda el objetivo y abre Hoy', async () => {
    await renderFlow();
    expect(screen.getByText('Paso 1 de 4')).toBeTruthy();
    expect(screen.queryByText(/HSK 2/)).toBeNull();
    await press('Continuar');

    expect(screen.getByText('Paso 2 de 4')).toBeTruthy();
    expect(screen.getByText('¿Desde dónde empiezas?')).toBeTruthy();
    await press('Empiezo de cero');
    await press('Continuar');

    expect(screen.getByText('Paso 3 de 4')).toBeTruthy();
    await press('Para aprender');
    await press('Crear mi plan');

    expect(mockCreateStudyPlan).toHaveBeenCalledWith([1]);
    expect(mockSubmitDiagnostic).not.toHaveBeenCalled();
    expect(mockUpdateSettings).toHaveBeenCalledWith({
      current_level: 1,
      goal: 'learn',
      exam_level: null,
      exam_date: null,
      onboarding_completed: true,
    });

    expect(screen.getByText('Paso 4 de 4')).toBeTruthy();
    expect(screen.getByText('Empiezas en HSK 1.')).toBeTruthy();
    expect(screen.getByText('Objetivo: aprender chino a tu ritmo.')).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
    await press('Empezar');

    expect(mockMarkOnboarded).toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith('/today');
  });

  it('elijo HSK 3 y examen de HSK 3 con fecha: plan de HSK 3 y ajustes con nivel y fecha', async () => {
    await renderFlow();
    await press('Continuar');
    await press('Elijo mi nivel');
    await press('HSK 3');
    await press('Continuar');

    await press('Para un examen HSK');
    // El nivel del examen empieza en el nivel actual.
    expect(screen.getByRole('button', { name: 'Examen de HSK 3' }).props.accessibilityState).toMatchObject({ selected: true });
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Mes siguiente' }));
    });
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: '17 de diciembre de 2026' }));
    });
    await press('Crear mi plan');

    expect(mockCreateStudyPlan).toHaveBeenCalledWith([3]);
    expect(mockUpdateSettings).toHaveBeenCalledWith({
      current_level: 3,
      goal: 'exam',
      exam_level: 3,
      exam_date: '2026-12-17',
      onboarding_completed: true,
    });
    expect(screen.getByText('Empiezas en HSK 3.')).toBeTruthy();
    expect(screen.getByText('Objetivo: examen de HSK 3, el 17 de diciembre de 2026.')).toBeTruthy();
  });

  it('de cero con examen de HSK 2 sin fecha: el examen puede ser de otro nivel', async () => {
    await renderFlow();
    await press('Continuar');
    await press('Empiezo de cero');
    await press('Continuar');
    await press('Para un examen HSK');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Examen de HSK 2' }));
    });
    await press('Crear mi plan');

    expect(mockCreateStudyPlan).toHaveBeenCalledWith([1]);
    expect(mockUpdateSettings).toHaveBeenCalledWith({
      current_level: 1,
      goal: 'exam',
      exam_level: 2,
      exam_date: null,
      onboarding_completed: true,
    });
    expect(screen.getByText('Objetivo: examen de HSK 2, sin fecha todavía.')).toBeTruthy();
  });

  it('examen y vuelta a aprender no guarda nivel del examen ni fecha', async () => {
    await renderFlow();
    await press('Continuar');
    await press('Empiezo de cero');
    await press('Continuar');
    await press('Para un examen HSK');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Mes siguiente' }));
    });
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: '17 de diciembre de 2026' }));
    });
    await press('Para aprender');
    await press('Crear mi plan');

    expect(mockUpdateSettings).toHaveBeenCalledWith(
      expect.objectContaining({ goal: 'learn', exam_level: null, exam_date: null }),
    );
  });

  it('ya sé algo: diagnóstico, manda lo reconocido y ubica con él', async () => {
    await renderFlow();
    await press('Continuar');
    await press('Ya sé algo');
    await press('Continuar');

    await press('Ya la sé');
    await press('No la sé');

    expect(screen.getByText('Paso 3 de 4')).toBeTruthy();
    await press('Para aprender');
    await press('Crear mi plan');

    expect(mockSubmitDiagnostic).toHaveBeenCalledWith([
      { word_id: 1, known: true },
      { word_id: 2, known: false },
    ]);
    // Una palabra de HSK 1 reconocida no basta para saltar a HSK 2.
    expect(mockCreateStudyPlan).toHaveBeenCalledWith([1]);
    expect(mockUpdateSettings).toHaveBeenCalledWith(expect.objectContaining({ current_level: 1 }));
  });

  it('«Atrás» vuelve al paso anterior conservando lo elegido', async () => {
    await renderFlow();
    await press('Continuar');
    await press('Elijo mi nivel');
    await press('HSK 2');
    await press('Continuar');
    await press('Atrás');

    expect(screen.getByText('Paso 2 de 4')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'HSK 2' }).props.accessibilityState).toMatchObject({ selected: true });
    await press('Atrás');
    expect(screen.getByText('Paso 1 de 4')).toBeTruthy();
    expect(screen.queryByText('Atrás')).toBeNull();
  });

  it('no deja continuar sin elegir punto de partida, nivel ni objetivo', async () => {
    await renderFlow();
    await press('Continuar');
    await press('Continuar');
    expect(screen.getByText('Paso 2 de 4')).toBeTruthy();

    await press('Elijo mi nivel');
    await press('Continuar');
    expect(screen.getByText('Paso 2 de 4')).toBeTruthy();

    await press('HSK 1');
    await press('Continuar');
    await press('Crear mi plan');
    expect(screen.getByText('Paso 3 de 4')).toBeTruthy();
    expect(mockCreateStudyPlan).not.toHaveBeenCalled();
  });

  it('pulsar dos veces «Crear mi plan» no crea dos planes', async () => {
    let resolvePlan: (value: unknown) => void = () => undefined;
    mockCreateStudyPlan.mockImplementation(() => new Promise((resolve) => { resolvePlan = resolve; }));

    await renderFlow();
    await press('Continuar');
    await press('Empiezo de cero');
    await press('Continuar');
    await press('Para aprender');
    await press('Crear mi plan');
    await press('Crear mi plan');
    await act(async () => resolvePlan({ deck_id: 'd1', scope_size: 300 }));

    expect(mockCreateStudyPlan).toHaveBeenCalledTimes(1);
  });
});
