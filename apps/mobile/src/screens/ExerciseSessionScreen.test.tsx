import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import type { ExerciseKind } from '@hanyu/domain';

const mockBuildExerciseSession = jest.fn();
const mockCheckExercise = jest.fn();
const mockGetToday = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockDismissTo = jest.fn();
let mockConfirm: { when: boolean; ask: (leave: () => void) => void } | null = null;
let mockParams: Record<string, string> = {};

jest.mock('../lib/data', () => ({
  getData: () => ({
    exercises: {
      buildExerciseSession: (...args: unknown[]) => mockBuildExerciseSession(...args),
      checkExercise: (...args: unknown[]) => mockCheckExercise(...args),
    },
    today: { getToday: () => mockGetToday() },
  }),
}));

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack, dismissTo: mockDismissTo, canGoBack: () => true }),
}));

// La confirmación al salir la hace la pila (useConfirmLeave, con sus pruebas); aquí
// se mira cuándo la pide la pantalla y qué pregunta.
jest.mock('../navigation/useConfirmLeave', () => ({
  useConfirmLeave: (when: boolean, ask: (leave: () => void) => void) => {
    mockConfirm = { when, ask };
  },
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const { ExerciseSessionScreen } = require('./ExerciseSessionScreen');

function exercise(id: string, type: ExerciseKind, extra: Record<string, unknown> = {}) {
  if (type === 'dictation') {
    return {
      id, type, hsk_level: 2, ...extra,
      prompt: { kind: 'dictation', audio_text: '你好' },
      solution: { kind: 'dictation', hanzi: '你好', pinyin: null },
      explanation: null,
    };
  }
  if (type === 'reorder') {
    return {
      id, type, hsk_level: 2, ...extra,
      prompt: { kind: 'reorder', tokens: ['我', '喜欢', '茶'] },
      solution: { kind: 'reorder', order: ['我', '喜欢', '茶'] },
      explanation: null,
    };
  }
  return {
    id, type, hsk_level: 2, ...extra,
    prompt: { kind: 'multiple_choice', question: '选择', options: ['A', 'B'] },
    solution: { kind: 'multiple_choice', correct: 'A' },
    explanation: null,
  };
}

const right = {
  correct: true,
  expected_answer: { kind: 'multiple_choice', correct: 'A' },
  submitted_answer: { kind: 'multiple_choice', option: 'A' },
  detail: { kind: 'simple' },
  explanation: 'A encaja con el contexto.',
};
const wrong = { ...right, correct: false, submitted_answer: { kind: 'multiple_choice', option: 'B' } };

async function renderSession() {
  await act(async () => {
    render(<ExerciseSessionScreen />);
  });
  await waitFor(() => expect(mockBuildExerciseSession).toHaveBeenCalled());
}

async function answer(option: 'A' | 'B') {
  await fireEvent.press(screen.getByText(option));
  await fireEvent.press(screen.getByText('Comprobar'));
}

describe('ExerciseSessionScreen', () => {
  beforeEach(() => {
    mockParams = {};
    mockBuildExerciseSession.mockReset();
    mockCheckExercise.mockReset();
    mockGetToday.mockReset().mockResolvedValue({ steps: [], profile: { current_level: 2 } });
    mockPush.mockReset();
    mockReplace.mockReset();
    mockBack.mockReset();
    mockDismissTo.mockReset();
    mockConfirm = null;
  });

  it('empieza sin portada, pide 5 y ordena de discriminación a producción', async () => {
    mockBuildExerciseSession.mockResolvedValue({
      unit_title: '离合词',
      exercises: [exercise('e1', 'dictation'), exercise('e2', 'multiple_choice'), exercise('e3', 'reorder')],
      length: 3,
    });

    await renderSession();

    expect(mockBuildExerciseSession).toHaveBeenCalledWith(null, 5, []);
    expect(screen.queryByText('Empezar')).toBeNull();
    expect(screen.getByText('选择')).toBeTruthy();
    expect(screen.getByText('1/3')).toBeTruthy();
  });

  it('no enseña el identificador interno ni repite un ejercicio', async () => {
    const one = exercise('e1', 'multiple_choice', { slug: 'l1-multiple-choice-01' });
    mockBuildExerciseSession.mockResolvedValue({ unit_title: '离合词', exercises: [one, one], length: 2 });

    await renderSession();

    expect(screen.getByText('1/1')).toBeTruthy();
    expect(screen.queryByText('l1-multiple-choice-01')).toBeNull();
  });

  it('corrige en el panel de abajo y termina con el resultado', async () => {
    mockBuildExerciseSession.mockResolvedValue({ unit_title: '离合词', exercises: [exercise('e1', 'multiple_choice')], length: 1 });
    mockCheckExercise.mockResolvedValue(right);

    await renderSession();
    await answer('A');

    await waitFor(() => expect(screen.getByText('¡Correcto!')).toBeTruthy());
    expect(screen.getByText('A encaja con el contexto.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Ver el resultado'));

    expect(screen.getByText('¡Todo bien!')).toBeTruthy();
    expect(screen.getByText('1 de 1 correcto')).toBeTruthy();
  });

  // Visto por el Plan 19: con pista y respuesta correcta salía a la vez
  // «Correcto con ayuda» y «No es la respuesta correcta.».
  it('con pista y respuesta correcta no dice que la respuesta es incorrecta', async () => {
    mockBuildExerciseSession.mockResolvedValue({ unit_title: '离合词', exercises: [exercise('e1', 'multiple_choice')], length: 1 });
    mockCheckExercise.mockResolvedValue({ ...right, correct: false, answer_correct: true, hint_used: true, explanation: null });

    await renderSession();
    await answer('A');

    await waitFor(() => expect(screen.getByText('Correcto con ayuda')).toBeTruthy());
    expect(screen.queryByText(/No es la respuesta correcta/)).toBeNull();
  });

  it('dice de dónde sale un ejercicio de relleno', async () => {
    mockBuildExerciseSession.mockResolvedValue({
      unit_title: '离合词', exercises: [exercise('e1', 'multiple_choice', { source: 'level' })], length: 1,
    });

    await renderSession();

    expect(screen.getByText('Repaso de otra unidad de tu nivel')).toBeTruthy();
  });

  it('al final propone lo siguiente de Hoy, no el simulacro', async () => {
    mockBuildExerciseSession.mockResolvedValue({ unit_title: '离合词', exercises: [exercise('e1', 'multiple_choice')], length: 1 });
    mockCheckExercise.mockResolvedValue(right);
    mockGetToday.mockResolvedValue({
      profile: { current_level: 2 },
      steps: [
        { kind: 'exercises', status: 'ready', payload: { completed: 5, target: 5 } },
        { kind: 'exam', status: 'ready', payload: {} },
        { kind: 'reading', status: 'ready', payload: { id: 'casa-03', completed: 0, target: 1 } },
      ],
    });

    await renderSession();
    await answer('A');
    await fireEvent.press(await screen.findByText('Ver el resultado'));

    await waitFor(() => expect(screen.getByText('Ejercicios de hoy completados')).toBeTruthy());
    expect(screen.queryByText(/[Ss]imulacro/)).toBeNull();
    await fireEvent.press(screen.getByText('Seguir con: Lectura'));
    // La lectura ocupa el sitio de la sesión: volver lleva a Hoy, no a la ronda acabada.
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/reading/[id]', params: { id: 'casa-03' } });
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('con fallos ofrece repasarlos, y «Otra ronda» prepara una sesión nueva', async () => {
    mockBuildExerciseSession.mockResolvedValue({
      unit_title: '离合词', exercises: [exercise('e1', 'multiple_choice', { target_word_id: 42 })], length: 1,
    });
    mockCheckExercise.mockResolvedValue(wrong);

    await renderSession();
    await answer('B');
    await fireEvent.press(await screen.findByText('Ver el resultado'));

    expect(screen.getByText('0 de 1 correctos')).toBeTruthy();
    await fireEvent.press(screen.getByText('Repasar el fallo'));
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/exercises', params: { mistakes: '42' } });

    await fireEvent.press(screen.getByText('Otra ronda'));
    await waitFor(() => expect(mockBuildExerciseSession).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('1/1')).toBeTruthy();
  });

  it('sin nada pendiente en Hoy, vuelve a Hoy', async () => {
    mockBuildExerciseSession.mockResolvedValue({ unit_title: '离合词', exercises: [exercise('e1', 'multiple_choice')], length: 1 });
    mockCheckExercise.mockResolvedValue(right);

    await renderSession();
    await answer('A');
    await fireEvent.press(await screen.findByText('Ver el resultado'));

    await fireEvent.press(screen.getByText('Volver a Hoy'));
    expect(mockDismissTo.mock.calls.at(-1)?.[0]).toBe('/today');
  });

  // UX-03: con otro paso pendiente, «Volver a Hoy» deshacía el historial y, si se
  // había entrado desde Práctica, llevaba a Práctica.
  it('con otro paso pendiente, «Volver a Hoy» también lleva a Hoy y no atrás', async () => {
    mockBuildExerciseSession.mockResolvedValue({ unit_title: '离合词', exercises: [exercise('e1', 'multiple_choice')], length: 1 });
    mockCheckExercise.mockResolvedValue(right);
    mockGetToday.mockResolvedValue({
      profile: { current_level: 2 },
      steps: [{ kind: 'reading', status: 'ready', payload: { id: 'casa-03', completed: 0, target: 1 } }],
    });

    await renderSession();
    await answer('A');
    await fireEvent.press(await screen.findByText('Ver el resultado'));
    await fireEvent.press(await screen.findByText('Volver a Hoy'));

    expect(mockDismissTo.mock.calls.at(-1)?.[0]).toBe('/today');
    expect(mockBack).not.toHaveBeenCalled();
  });

  // UX-07: la ✕ salía sin avisar y se perdía la ronda.
  it('a mitad de ronda, salir pide confirmación; al empezar o al terminar, no', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockBuildExerciseSession.mockResolvedValue({
      unit_title: '离合词', exercises: [exercise('e1', 'multiple_choice'), exercise('e2', 'multiple_choice')], length: 2,
    });
    mockCheckExercise.mockResolvedValue(right);

    await renderSession();
    expect(mockConfirm?.when).toBe(false);

    await answer('A');
    expect(mockConfirm?.when).toBe(true);

    const leave = jest.fn();
    mockConfirm?.ask(leave);
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    expect(buttons.map((button) => button.text)).toEqual(['Seguir con la ronda', 'Salir']);
    buttons[1].onPress?.();
    expect(leave).toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Continuar'));
    await answer('A');
    await fireEvent.press(await screen.findByText('Ver el resultado'));
    expect(mockConfirm?.when).toBe(false);
    alert.mockRestore();
  });

  it('el cuaderno de errores pide esas palabras', async () => {
    mockParams = { mistakes: '4,9' };
    mockBuildExerciseSession.mockResolvedValue({ unit_title: 'Cuaderno de errores', exercises: [exercise('e1', 'multiple_choice')], length: 1 });

    await renderSession();

    expect(mockBuildExerciseSession).toHaveBeenCalledWith(null, 5, [4, 9]);
  });

  it('la ✕ cierra la sesión', async () => {
    mockBuildExerciseSession.mockResolvedValue({ unit_title: '离合词', exercises: [exercise('e1', 'multiple_choice')], length: 1 });

    await renderSession();
    await fireEvent.press(screen.getByLabelText('Cerrar los ejercicios'));

    expect(mockBack).toHaveBeenCalled();
  });
});
