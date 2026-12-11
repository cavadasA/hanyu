import { fireEvent, render } from '@testing-library/react-native';
import { LibraryHomeScreen } from './LibraryHomeScreen';
import { PracticeHomeScreen } from './PracticeHomeScreen';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
}));

describe('content tab navigation', () => {
  beforeEach(() => {
    mockPush.mockClear();
  });

  // P3: el simulacro, lo que distingue a la app, iba escondido como segunda
  // tarjeta dentro de Ejercicios. Ahora abre el índice de Práctica.
  it('el simulacro es la primera entrada de Práctica, sin nivel fijo', async () => {
    const practice = await render(<PracticeHomeScreen />);
    const buttons = practice.getAllByRole('button');

    expect(buttons[0].props.accessibilityLabel).toBe('Hacer un simulacro');
    expect(practice.getByText('Simulacro HSK')).toBeTruthy();
    expect(practice.queryByText(/HSK 2/)).toBeNull();
    await fireEvent.press(practice.getByRole('button', { name: 'Hacer un simulacro' }));
    expect(mockPush).toHaveBeenLastCalledWith('/exam/next');
    await practice.unmount();
  });

  it('opens every content destination from its tab landing screen', async () => {
    const practice = await render(<PracticeHomeScreen />);

    await fireEvent.press(practice.getByRole('button', { name: 'Ejercicios' }));
    expect(mockPush).toHaveBeenLastCalledWith('/practice/exercises');

    await fireEvent.press(practice.getByRole('button', { name: 'Lecturas' }));
    expect(mockPush).toHaveBeenLastCalledWith('/practice/readings');

    await fireEvent.press(practice.getByRole('button', { name: 'Cuaderno de errores' }));
    expect(mockPush).toHaveBeenLastCalledWith('/practice/mistakes');

    await fireEvent.press(practice.getByRole('button', { name: 'Expresión' }));
    expect(mockPush).toHaveBeenLastCalledWith('/practice/expression');
    await practice.unmount();

    const library = await render(<LibraryHomeScreen />);
    await fireEvent.press(library.getByRole('button', { name: 'Palabras' }));
    expect(mockPush).toHaveBeenLastCalledWith('/library/words');

    await fireEvent.press(library.getByRole('button', { name: 'Gramática' }));
    expect(mockPush).toHaveBeenLastCalledWith('/library/grammar');
  });
});
