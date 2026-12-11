import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import SettingsScreen from './SettingsScreen';
import { mocks, resetMocks } from '../settings/settingsTestSupport';

jest.mock('../lib/data', () => require('../settings/settingsTestSupport').dataModule);
jest.mock('expo-router', () => require('../settings/settingsTestSupport').routerModule);
jest.mock('../offline/OfflineReviewProvider', () => require('../settings/settingsTestSupport').offlineModule);
jest.mock('../session/SessionProvider', () => require('../settings/settingsTestSupport').sessionModule);
jest.mock('../theme/ThemeProvider', () => require('../settings/settingsTestSupport').themeModule);
jest.mock('../reminders/reminders', () => require('../settings/settingsTestSupport').remindersModule);

async function renderSettings() {
  await act(async () => {
    await render(<SettingsScreen />);
  });
}

// Tú → ⚙ Ajustes: las decisiones de cuenta y de dispositivo, agrupadas.
describe('SettingsScreen', () => {
  beforeEach(resetMocks);

  it('agrupa Notificaciones, Preferencias y Cuenta', async () => {
    await renderSettings();
    expect(screen.getByText('NOTIFICACIONES')).toBeTruthy();
    expect(screen.getByText('Recordatorio diario')).toBeTruthy();
    expect(screen.getByText('PREFERENCIAS')).toBeTruthy();
    expect(screen.getByText('CUENTA')).toBeTruthy();
  });

  it('las tarjetas se ajustan en Repasos, no aquí', async () => {
    await renderSettings();
    expect(screen.queryByText(/Tarjetas nuevas al día/)).toBeNull();
    expect(screen.queryByText('Retención objetivo')).toBeNull();
  });

  describe('Preferencias', () => {
    it('cambiar el tema lo guarda y lo aplica en el acto', async () => {
      mocks.updateSettings.mockResolvedValue({ theme: 'dark' });
      await renderSettings();
      await fireEvent.press(screen.getByText('Oscuro'));
      expect(mocks.updateSettings).toHaveBeenCalledWith({ theme: 'dark' });
      expect(mocks.setPreference).toHaveBeenCalledWith('dark');
    });

    it('si no se guarda, vuelve al tema anterior y lo dice', async () => {
      mocks.updateSettings.mockRejectedValue({ message: 'Failed to save settings' });
      await renderSettings();
      await fireEvent.press(screen.getByText('Oscuro'));
      expect(mocks.setPreference.mock.calls).toEqual([['dark'], ['light']]);
      expect(screen.getByText('Failed to save settings')).toBeTruthy();
    });

    // Cambia el contenido de estudio: se nombra así, y no «glosas».
    it('«Idioma de las traducciones» guarda el idioma de las ayudas', async () => {
      mocks.updateSettings.mockResolvedValue({ support_language: 'en' });
      await renderSettings();
      expect(screen.queryByText('Idioma de las glosas')).toBeNull();
      expect(screen.getByText('Idioma de las traducciones')).toBeTruthy();
      await fireEvent.press(screen.getByText('Inglés'));
      expect(mocks.updateSettings).toHaveBeenCalledWith({ support_language: 'en' });
    });
  });

  describe('Cuenta', () => {
    it('muestra el correo', async () => {
      await renderSettings();
      expect(screen.getByText('learner@example.com')).toBeTruthy();
    });

    it('cierra la sesión', async () => {
      await renderSettings();
      await fireEvent.press(screen.getByText('Cerrar sesión'));
      expect(mocks.signOut).toHaveBeenCalledTimes(1);
    });

    it('enlaza la política de privacidad y los términos, y vuelven a Ajustes', async () => {
      await renderSettings();
      await fireEvent.press(screen.getByText('Política de privacidad'));
      expect(mocks.push).toHaveBeenLastCalledWith('/legal/privacidad?from=settings');
      await fireEvent.press(screen.getByText('Términos de uso'));
      expect(mocks.push).toHaveBeenLastCalledWith('/legal/terminos?from=settings');
    });
  });

  // P2: Apple exige poder borrar la cuenta desde la app. Dos confirmaciones;
  // sólo la segunda borra, y si el servidor falla no se cierra la sesión.
  describe('eliminar la cuenta', () => {
    type AlertButton = { text?: string; onPress?: () => void };
    let alerts: { title: string; buttons: AlertButton[] }[];

    beforeEach(() => {
      alerts = [];
      jest.spyOn(Alert, 'alert').mockImplementation((title, _message, buttons) => {
        alerts.push({ title, buttons: (buttons ?? []) as AlertButton[] });
      });
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    async function pressAlertButton(index: number, text: string) {
      await act(async () => {
        alerts[index].buttons.find((button) => button.text === text)?.onPress?.();
      });
    }

    it('pide dos confirmaciones y después borra y cierra la sesión', async () => {
      mocks.deleteAccount.mockResolvedValue(undefined);
      await renderSettings();

      await fireEvent.press(screen.getByText('Eliminar cuenta'));
      expect(alerts[0].title).toBe('¿Eliminar tu cuenta?');
      await pressAlertButton(0, 'Continuar');
      expect(alerts[1].title).toBe('Última confirmación');
      expect(mocks.deleteAccount).not.toHaveBeenCalled();

      await pressAlertButton(1, 'Eliminar mi cuenta');
      expect(mocks.deleteAccount).toHaveBeenCalledTimes(1);
      expect(mocks.forgetDevice).toHaveBeenCalled();
      expect(mocks.signOut).toHaveBeenCalled();
    });

    it('«Cancelar» en cualquiera de los dos pasos no borra', async () => {
      await renderSettings();
      await fireEvent.press(screen.getByText('Eliminar cuenta'));
      await pressAlertButton(0, 'Cancelar');
      expect(alerts).toHaveLength(1);

      await fireEvent.press(screen.getByText('Eliminar cuenta'));
      await pressAlertButton(1, 'Continuar');
      await pressAlertButton(2, 'Cancelar');
      expect(mocks.deleteAccount).not.toHaveBeenCalled();
    });

    it('si el borrado falla, lo dice y no cierra la sesión', async () => {
      mocks.deleteAccount.mockRejectedValue(
        Object.assign(new Error('500'), {
          userMessage: 'No se ha podido borrar la cuenta. No se ha borrado nada; inténtalo de nuevo.',
        }),
      );
      await renderSettings();
      await fireEvent.press(screen.getByText('Eliminar cuenta'));
      await pressAlertButton(0, 'Continuar');
      await pressAlertButton(1, 'Eliminar mi cuenta');

      expect(screen.getByText('No se ha podido borrar la cuenta. No se ha borrado nada; inténtalo de nuevo.')).toBeTruthy();
      expect(mocks.signOut).not.toHaveBeenCalled();
    });
  });
});
