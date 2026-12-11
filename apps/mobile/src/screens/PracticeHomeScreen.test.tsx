import { act, render, screen } from '@testing-library/react-native';
import { PracticeHomeScreen } from './PracticeHomeScreen';

const mockGetSettings = jest.fn();

jest.mock('../lib/data', () => ({
  getData: () => ({ settings: { getSettings: () => mockGetSettings() } }),
}));

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

const TITLES = /^(Simulacro HSK|Ejercicios|Lecturas|Cuaderno de errores|Expresión)$/;

async function titles() {
  await act(async () => {
    await render(<PracticeHomeScreen />);
  });
  return screen.getAllByText(TITLES).map((node) => node.props.children as string);
}

// Prueba integral multinivel: el simulacro salía el primero también para quien
// sólo quiere aprender. Con objetivo «aprender» va al final; con examen, primero.
describe('PracticeHomeScreen', () => {
  it('con objetivo de examen, el simulacro va primero', async () => {
    mockGetSettings.mockResolvedValue({ goal: 'exam' });
    expect((await titles())[0]).toBe('Simulacro HSK');
  });

  it('para quien sólo aprende, el simulacro va al final', async () => {
    mockGetSettings.mockResolvedValue({ goal: 'learn' });
    const order = await titles();
    expect(order[0]).toBe('Ejercicios');
    expect(order[order.length - 1]).toBe('Simulacro HSK');
  });
});
