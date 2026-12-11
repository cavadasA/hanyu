import { act, fireEvent, render, screen } from '@testing-library/react-native';
import PausedCardsScreen from './PausedCardsScreen';
import { mocks, resetMocks } from '../settings/settingsTestSupport';

jest.mock('../lib/data', () => require('../settings/settingsTestSupport').dataModule);
jest.mock('expo-router', () => require('../settings/settingsTestSupport').routerModule);
jest.mock('../theme/ThemeProvider', () => require('../settings/settingsTestSupport').themeModule);

const LEECH = {
  id: 'state-1',
  target_kind: 'word',
  target_id: 42,
  skill: 'recognition',
  lapses: 8,
  word: { hanzi: '学', pinyin: 'xué', meaning_es: 'estudiar', meaning_en: 'to study' },
};

async function renderPaused() {
  await act(async () => {
    await render(<PausedCardsScreen />);
  });
}

// Repasos → Tarjetas pausadas (antes «Necesitan atención», en Tú).
describe('PausedCardsScreen', () => {
  beforeEach(resetMocks);

  it('explica por qué están en pausa y enseña el hanzi, no el id interno', async () => {
    mocks.getLeechStates.mockResolvedValue([LEECH]);
    await renderPaused();
    expect(screen.getByText(/deja de salir en los repasos/)).toBeTruthy();
    expect(screen.getByText('学 · 8 fallos')).toBeTruthy();
    expect(screen.queryByText('Palabra 42 · 8 fallos')).toBeNull();
  });

  it('«Reactivar» limpia la pausa y la quita de la lista', async () => {
    mocks.getLeechStates.mockResolvedValue([LEECH]);
    mocks.clearLeech.mockResolvedValue(undefined);
    await renderPaused();
    await fireEvent.press(screen.getByRole('button', { name: 'Reactivar' }));

    expect(mocks.clearLeech).toHaveBeenCalledWith({ target_kind: 'word', target_id: 42, skill: 'recognition' });
    expect(screen.queryByText('学 · 8 fallos')).toBeNull();
  });

  it('sin tarjetas en pausa, lo dice', async () => {
    await renderPaused();
    expect(screen.getByText('No tienes tarjetas en pausa')).toBeTruthy();
  });

  it('si la lista no carga, lo dice', async () => {
    mocks.getLeechStates.mockRejectedValue({ message: 'Sin conexión' });
    await renderPaused();
    expect(screen.getByText('Sin conexión')).toBeTruthy();
    expect(screen.queryByText('No tienes tarjetas en pausa')).toBeNull();
  });
});
