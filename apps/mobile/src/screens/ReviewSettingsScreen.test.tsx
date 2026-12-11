import { act, fireEvent, render, screen } from '@testing-library/react-native';
import ReviewSettingsScreen from './ReviewSettingsScreen';
import { mocks, resetMocks } from '../settings/settingsTestSupport';

jest.mock('../lib/data', () => require('../settings/settingsTestSupport').dataModule);
jest.mock('expo-router', () => require('../settings/settingsTestSupport').routerModule);
jest.mock('../offline/OfflineReviewProvider', () => require('../settings/settingsTestSupport').offlineModule);
jest.mock('../theme/ThemeProvider', () => require('../settings/settingsTestSupport').themeModule);

async function renderReviewSettings() {
  await act(async () => {
    await render(<ReviewSettingsScreen />);
  });
}

// Repasos → Ajustes de repaso: cuántas tarjetas entran y cómo se programan.
describe('ReviewSettingsScreen', () => {
  beforeEach(resetMocks);

  it('enseña los valores de hoy y dice que valen para todos los mazos', async () => {
    await renderReviewSettings();
    expect(screen.getByText('Tarjetas nuevas al día: 10')).toBeTruthy();
    expect(screen.getByText('Límite de repasos al día: 200')).toBeTruthy();
    expect(screen.getByText('Tamaño de la sesión: 20')).toBeTruthy();
    expect(screen.getByText(/todos tus mazos/)).toBeTruthy();
  });

  it('guarda las tarjetas nuevas al día', async () => {
    mocks.updateSettings.mockResolvedValue({ new_cards_per_day: 15 });
    await renderReviewSettings();
    await fireEvent.press(screen.getByLabelText('Subir tarjetas nuevas al día'));
    expect(mocks.updateSettings).toHaveBeenCalledWith({ new_cards_per_day: 15 });
  });

  it('si no se guarda, lo dice y deja el valor anterior', async () => {
    mocks.updateSettings.mockRejectedValue({ message: 'Failed to save settings' });
    await renderReviewSettings();
    await fireEvent.press(screen.getByLabelText('Subir tarjetas nuevas al día'));
    expect(screen.getByText('Failed to save settings')).toBeTruthy();
    expect(screen.getByText('Tarjetas nuevas al día: 10')).toBeTruthy();
  });

  describe('Opciones avanzadas', () => {
    it('la retención y el orden están plegados', async () => {
      await renderReviewSettings();
      expect(screen.queryByText('Retención objetivo')).toBeNull();
      expect(screen.queryByText('Orden de las tarjetas')).toBeNull();
    });

    it('al abrirlas, la retención se guarda y se aplica a los repasos sin conexión', async () => {
      mocks.updateSettings.mockResolvedValue({ request_retention: 0.85 });
      await renderReviewSettings();
      await fireEvent.press(screen.getByRole('button', { name: 'Opciones avanzadas' }));

      expect(screen.getByText('Orden de las tarjetas')).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Relajado (0,85)' }));
      expect(mocks.updateSettings).toHaveBeenCalledWith({ request_retention: 0.85 });
      expect(mocks.updateReviewSettings).toHaveBeenCalledWith({ request_retention: 0.85 });
    });
  });
});
