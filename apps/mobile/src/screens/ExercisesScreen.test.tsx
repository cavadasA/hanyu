import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockBuildExerciseSession = jest.fn();
const mockGetToday = jest.fn();
const mockPush = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('../lib/data', () => ({
  getData: () => ({
    exercises: { buildExerciseSession: (...args: unknown[]) => mockBuildExerciseSession(...args) },
    today: { getToday: () => mockGetToday() },
  }),
}));

jest.mock('expo-router', () => {
  const React = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  return {
    useLocalSearchParams: () => mockParams,
    useRouter: () => ({ push: mockPush }),
    useFocusEffect: (callback: () => void | (() => void)) => React.useEffect(callback, [callback]),
    Redirect: ({ href }: { href: unknown }) => <Text>{`redirect:${JSON.stringify(href)}`}</Text>,
  };
});

const { ExercisesScreen } = require('./ExercisesScreen');

const mc = (id: string, source?: string) => ({
  id,
  type: 'multiple_choice',
  hsk_level: 2,
  ...(source ? { source } : {}),
  prompt: { kind: 'multiple_choice', question: '选择', options: ['A', 'B'] },
  solution: { kind: 'multiple_choice', correct: 'A' },
  explanation: null,
});

function todayWith(completed: number) {
  return { steps: [{ kind: 'exercises', status: 'ready', payload: { completed, target: 5 } }], profile: { current_level: 2 } };
}

async function renderPortada() {
  await act(async () => {
    render(<ExercisesScreen />);
  });
  await waitFor(() => expect(mockBuildExerciseSession).toHaveBeenCalled());
}

describe('ExercisesScreen (portada)', () => {
  beforeEach(() => {
    mockParams = {};
    mockBuildExerciseSession.mockReset();
    mockGetToday.mockReset().mockResolvedValue(todayWith(0));
    mockPush.mockReset();
  });

  it('propone la unidad activa, en chino y en español, sin pedir nivel ni tipo', async () => {
    mockBuildExerciseSession.mockResolvedValue({
      unit_title: '离合词', unit_title_es: 'Verbos separables', exercises: [mc('e1')], length: 1,
    });

    await renderPortada();
    // UX-06: una flecha visible sube al índice de la sección.
    expect(await screen.findByRole('button', { name: 'Volver a Práctica' })).toBeTruthy();

    expect(screen.getByText('离合词')).toBeTruthy();
    expect(screen.getByText('Verbos separables')).toBeTruthy();
    expect(screen.queryByText('HSK 1')).toBeNull();
  });

  // Ejercicios decía «Unidad activa: Repaso HSK 1» mientras Hoy decía 方位名词.
  it('si la unidad aún no tiene ejercicios propios, lo dice', async () => {
    mockBuildExerciseSession.mockResolvedValue({
      unit_title: '方位名词', review_fallback: true, hsk_level: 1, exercises: [mc('e1')], length: 1,
    });

    await renderPortada();

    expect(screen.getByText('Todavía no tiene ejercicios propios: repaso general de HSK 1')).toBeTruthy();
  });

  it('dice de dónde salen los cinco: la unidad y el repaso', async () => {
    mockBuildExerciseSession.mockResolvedValue({
      unit_title: '离合词',
      exercises: [mc('e1', 'unit'), mc('e2', 'unit'), mc('e3', 'unit'), mc('e4', 'level'), mc('e5', 'mistake')],
      length: 5,
    });

    await renderPortada();

    expect(screen.getByText('5 ejercicios: 3 de la unidad y 2 de repaso')).toBeTruthy();
  });

  it('con un solo ejercicio dice «1 ejercicio», en singular', async () => {
    mockBuildExerciseSession.mockResolvedValue({ unit_title: '方位名词', exercises: [mc('e1')], length: 1 });

    await renderPortada();

    expect(screen.getByText('1 ejercicio')).toBeTruthy();
  });

  it('dice cómo va el día y «Empezar» abre la sesión a pantalla completa', async () => {
    mockGetToday.mockResolvedValue(todayWith(3));
    mockBuildExerciseSession.mockResolvedValue({ unit_title: '离合词', exercises: [mc('e1')], length: 1 });

    await renderPortada();

    await waitFor(() => expect(screen.getByText('Hoy llevas 3 de 5')).toBeTruthy());
    await fireEvent.press(screen.getByText('Empezar'));
    expect(mockPush).toHaveBeenCalledWith('/exercises');
  });

  it('con el bloque de hoy hecho, lo dice y ofrece otra ronda', async () => {
    mockGetToday.mockResolvedValue(todayWith(5));
    mockBuildExerciseSession.mockResolvedValue({ unit_title: '离合词', exercises: [mc('e1')], length: 1 });

    await renderPortada();

    await waitFor(() => expect(screen.getByText('Ejercicios de hoy completados')).toBeTruthy());
    expect(screen.getByText('Otra ronda')).toBeTruthy();
  });

  it('no ofrece el simulacro: está en Práctica', async () => {
    mockBuildExerciseSession.mockResolvedValue({ unit_title: '离合词', exercises: [mc('e1')], length: 1 });

    await renderPortada();

    expect(screen.queryByText(/Simulacro/)).toBeNull();
  });

  it('con ?mistakes= va directa a la sesión del cuaderno', async () => {
    mockParams = { mistakes: '4,9' };
    mockBuildExerciseSession.mockResolvedValue({ unit_title: '离合词', exercises: [], length: 0 });

    await act(async () => {
      render(<ExercisesScreen />);
    });

    expect(screen.getByText(/redirect:.*"\/exercises".*"mistakes":"4,9"/)).toBeTruthy();
  });
});
