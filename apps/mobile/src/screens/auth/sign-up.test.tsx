import { fireEvent, render, screen } from '@testing-library/react-native';
import SignUp from '../../../app/(auth)/sign-up';

const mockSignUp = jest.fn();

jest.mock('../../lib/data', () => ({
  getData: () => ({ auth: { signUp: (input: unknown) => mockSignUp(input as never) } }),
}));

jest.mock('expo-router', () => {
  const React = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');

  return {
    Link: ({ children }: { children: React.ReactNode }) =>
      React.createElement(Text, null, children),
  };
});

describe('SignUp', () => {
  beforeEach(() => mockSignUp.mockReset());

  it('submits trimmed credentials', async () => {
    mockSignUp.mockResolvedValue({ session: null });

    await render(<SignUp />);
    await fireEvent.changeText(screen.getByLabelText('Correo electrónico'), ' learner@example.com ');
    await fireEvent.changeText(screen.getByLabelText('Contraseña'), 'secret123');
    await fireEvent.press(screen.getByText('Crear cuenta'));

    expect(mockSignUp).toHaveBeenCalledWith({
      email: 'learner@example.com',
      password: 'secret123',
    });
    expect(screen.getByText(/Revisa tu correo/)).toBeTruthy();
  });

  // Con los campos vacíos, Supabase contesta «anonymous_provider_disabled» y la
  // pantalla decía sólo «No se pudo crear la cuenta». El placeholder promete
  // «Al menos 8 caracteres», pero el servidor local acepta 6: el mínimo lo
  // marca la app.
  it('pide correo y contraseña antes de llamar al servidor', async () => {
    await render(<SignUp />);
    await fireEvent.press(screen.getByText('Crear cuenta'));

    expect(mockSignUp).not.toHaveBeenCalled();
    expect(screen.getByText('Escribe tu correo electrónico.')).toBeTruthy();
  });

  it('rechaza un correo sin formato de correo', async () => {
    await render(<SignUp />);
    await fireEvent.changeText(screen.getByLabelText('Correo electrónico'), 'learner');
    await fireEvent.changeText(screen.getByLabelText('Contraseña'), 'secret123');
    await fireEvent.press(screen.getByText('Crear cuenta'));

    expect(mockSignUp).not.toHaveBeenCalled();
    expect(screen.getByText('Ese correo no parece válido.')).toBeTruthy();
  });

  it('exige la contraseña de 8 caracteres que promete', async () => {
    await render(<SignUp />);
    await fireEvent.changeText(screen.getByLabelText('Correo electrónico'), 'learner@example.com');
    await fireEvent.changeText(screen.getByLabelText('Contraseña'), 'abc123');
    await fireEvent.press(screen.getByText('Crear cuenta'));

    expect(mockSignUp).not.toHaveBeenCalled();
    expect(screen.getByText('La contraseña necesita al menos 8 caracteres.')).toBeTruthy();
  });

  it('quita el aviso de error en cuanto se corrige un campo', async () => {
    await render(<SignUp />);
    await fireEvent.press(screen.getByText('Crear cuenta'));
    expect(screen.getByText('Escribe tu correo electrónico.')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Correo electrónico'), 'l');
    expect(screen.queryByText('Escribe tu correo electrónico.')).toBeNull();
  });

  it('enlaza los términos y la privacidad antes de crear la cuenta', async () => {
    await render(<SignUp />);

    expect(screen.getByText('Términos de uso')).toBeTruthy();
    expect(screen.getByText('Política de privacidad')).toBeTruthy();
  });
});
