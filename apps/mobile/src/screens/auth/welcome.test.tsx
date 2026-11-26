import { fireEvent, render, screen } from '@testing-library/react-native';
import Welcome from '../../../app/(auth)/welcome';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
}));

describe('Welcome', () => {
  beforeEach(() => mockPush.mockReset());

  it('presenta la app sin saludar como si ya tuvieras cuenta', async () => {
    await render(<Welcome />);

    expect(screen.queryByText(/Hola de nuevo/)).toBeNull();
    expect(screen.getByText('Aprende chino en español')).toBeTruthy();
    expect(screen.getByText('CHINO EN ESPAÑOL')).toBeTruthy();
    expect(screen.queryByText(/HSK 2/)).toBeNull();
  });

  it('«Empezar» lleva al registro y «Ya tengo cuenta» a la entrada', async () => {
    await render(<Welcome />);

    await fireEvent.press(screen.getByText('Empezar'));
    expect(mockPush).toHaveBeenLastCalledWith('/sign-up');

    await fireEvent.press(screen.getByText('Ya tengo cuenta'));
    expect(mockPush).toHaveBeenLastCalledWith('/sign-in');
  });
});
