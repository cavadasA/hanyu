import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import YouScreen from './YouScreen';

const mockGetSettings = jest.fn();
const mockUpdateSettings = jest.fn();
const mockSignOut = jest.fn();
const mockGetDashboard = jest.fn();
const mockGetLeechStates = jest.fn();
const mockSetSkillSuspended = jest.fn();
const mockClearLeech = jest.fn();
const mockUpdateReviewSettings = jest.fn();
const mockDeleteAccount = jest.fn();
const mockForgetDevice = jest.fn();
const mockSetCurrentLevel = jest.fn();

jest.mock('../lib/data', () => ({
  getData: () => ({
    settings: {
      getSettings: () => mockGetSettings(),
      updateSettings: (input: unknown) => mockUpdateSettings(input as never),
    },
    stats: {
      getDashboard: () => mockGetDashboard(),
    },
    account: { deleteAccount: () => mockDeleteAccount() },
    level: { setCurrentLevel: (level: number) => mockSetCurrentLevel(level) },
    skills: {
      getLeechStates: (skill: string) => mockGetLeechStates(skill),
      setSkillSuspended: (input: unknown) => mockSetSkillSuspended(input),
      clearLeech: (input: unknown) => mockClearLeech(input),
    },
  }),
}));

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

jest.mock('../offline/OfflineReviewProvider', () => ({
  useOfflineReview: () => ({ updateReviewSettings: mockUpdateReviewSettings }),
}));


jest.mock('../session/SessionProvider', () => ({
  useSession: () => ({
    session: { user: { id: 'user-1', email: 'learner@example.com' } },
    loading: false,
    signOut: () => mockSignOut(),
    forgetDevice: () => mockForgetDevice(),
  }),
}));

const mockSetPreference = jest.fn();

jest.mock('../theme/ThemeProvider', () => ({
  useTheme: () => ({
    scheme: 'light',
    preference: 'light',
    setPreference: mockSetPreference,
    colors: {
      bg: '#ffffff',
      surface: '#f9fafb',
      text: '#111827',
      textMuted: '#6b7280',
      border: '#e5e7eb',
      vermilion: '#e23d28',
      gold: '#d4a017',
      onAccent: '#ffffff',
    },
  }),
}));

const settings = {
  user_id: 'user-1',
  theme: 'light',
  support_language: 'es',
  current_level: 2,
  new_cards_per_day: 10,
  review_limit_per_day: 200,
  session_size: 20,
  request_retention: 0.9,
  card_order: 'due',
  exam_date: null,
};

async function renderYou() {
  await act(async () => {
    await render(<YouScreen />);
  });
}

describe('YouScreen', () => {
  beforeEach(() => {
    mockGetSettings.mockReset();
    mockUpdateSettings.mockReset();
    mockSignOut.mockReset();
    mockSetPreference.mockReset();
    mockGetDashboard.mockReset();
    mockGetLeechStates.mockReset();
    mockSetSkillSuspended.mockReset();
    mockClearLeech.mockReset();
    mockUpdateReviewSettings.mockReset();
    mockGetLeechStates.mockResolvedValue([]);
    mockGetDashboard.mockResolvedValue({
      cards: { by_status: { mastered: 47 } },
      exercise_stats: { accuracy: 82 },
    });
  });

  it('shows the signed-in email and the current settings', async () => {
    mockGetSettings.mockResolvedValue(settings);

    await renderYou();

    expect(screen.getByText('learner@example.com')).toBeTruthy();
    expect(screen.getByText('Tarjetas nuevas al día: 10')).toBeTruthy();
    expect(screen.getByText('Límite de repasos al día: 200')).toBeTruthy();
    expect(screen.getByText('Tamaño de la sesión: 20')).toBeTruthy();
    // El nivel va de 1 a 3 (Plan 16): sólo los niveles con contenido.
    expect(screen.getByRole('button', { name: '3' })).toBeTruthy();
  });

  // Plan 16: sólo los niveles con contenido, y cambiar de nivel trae su mazo.
  it('«Nivel actual» ofrece HSK 1, 2 y 3', async () => {
    mockGetSettings.mockResolvedValue(settings);
    await renderYou();
    expect(screen.getByRole('button', { name: '1' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '3' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '4' })).toBeNull();
  });

  it('cambiar el nivel guarda el nivel con su mazo', async () => {
    mockGetSettings.mockResolvedValue(settings);
    mockSetCurrentLevel.mockResolvedValue(undefined);
    await renderYou();
    await fireEvent.press(screen.getByRole('button', { name: '3' }));
    expect(mockSetCurrentLevel).toHaveBeenCalledWith(3);
    expect(mockUpdateSettings).not.toHaveBeenCalledWith(expect.objectContaining({ current_level: 3 }));
  });

  it('persists a theme change and applies it immediately', async () => {
    mockGetSettings.mockResolvedValue(settings);
    mockUpdateSettings.mockResolvedValue({ ...settings, theme: 'dark' });

    await renderYou();
    await fireEvent.press(screen.getByText('Oscuro'));

    expect(mockUpdateSettings).toHaveBeenCalledWith({ theme: 'dark' });
    expect(mockSetPreference).toHaveBeenCalledWith('dark');
  });

  it('restores the previous theme when persistence fails', async () => {
    mockGetSettings.mockResolvedValue(settings);
    mockUpdateSettings.mockRejectedValue({ message: 'Failed to save settings' });

    await renderYou();
    await fireEvent.press(screen.getByText('Oscuro'));

    expect(mockSetPreference.mock.calls).toEqual([['dark'], ['light']]);
    expect(screen.getByText('Failed to save settings')).toBeTruthy();
  });

  it('persists a new-cards-per-day change', async () => {
    mockGetSettings.mockResolvedValue(settings);
    mockUpdateSettings.mockResolvedValue({ ...settings, new_cards_per_day: 15 });

    await renderYou();
    await fireEvent.press(screen.getByLabelText('Subir tarjetas nuevas al día'));

    expect(mockUpdateSettings).toHaveBeenCalledWith({ new_cards_per_day: 15 });
  });

  it('persists a support-language change', async () => {
    mockGetSettings.mockResolvedValue(settings);
    mockUpdateSettings.mockResolvedValue({ ...settings, support_language: 'en' });

    await renderYou();
    await fireEvent.press(screen.getByText('Inglés'));

    expect(mockUpdateSettings).toHaveBeenCalledWith({ support_language: 'en' });
  });

  it('permite guardar la fecha del examen desde el perfil', async () => {
    mockGetSettings.mockResolvedValue(settings);
    mockUpdateSettings.mockResolvedValue({ ...settings, exam_date: '2026-10-15' });

    await renderYou();
    await fireEvent.changeText(screen.getByLabelText('Fecha del examen'), '2026-10-15');
    await fireEvent.press(screen.getByText('Guardar la fecha del examen'));

    expect(mockUpdateSettings).toHaveBeenCalledWith({ exam_date: '2026-10-15' });
  });

  it('avisa antes de guardar una fecha de examen inválida', async () => {
    mockGetSettings.mockResolvedValue(settings);

    await renderYou();
    await fireEvent.changeText(screen.getByLabelText('Fecha del examen'), '2026-13-45');
    await fireEvent.press(screen.getByText('Guardar la fecha del examen'));

    expect(mockUpdateSettings).not.toHaveBeenCalled();
    expect(screen.getByText('Usa una fecha real con formato AAAA-MM-DD')).toBeTruthy();
  });

  it('persists the target retention setting', async () => {
    mockGetSettings.mockResolvedValue(settings);
    mockUpdateSettings.mockResolvedValue({ ...settings, request_retention: 0.85 });

    await renderYou();
    expect(screen.getByText('Equilibrado')).toBeTruthy();
    expect(screen.getByText('0,90')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Relajado (0,85)' }));

    expect(mockUpdateSettings).toHaveBeenCalledWith({ request_retention: 0.85 });
    expect(mockUpdateReviewSettings).toHaveBeenCalledWith({ request_retention: 0.85 });
  });

  it('shows a retryable error and rolls back when saving fails', async () => {
    mockGetSettings.mockResolvedValue(settings);
    mockUpdateSettings.mockRejectedValue({ message: 'Failed to save settings' });

    await renderYou();
    await fireEvent.press(screen.getByLabelText('Subir tarjetas nuevas al día'));

    expect(screen.getByText('Failed to save settings')).toBeTruthy();
    expect(screen.getByText('Tarjetas nuevas al día: 10')).toBeTruthy();
  });

  it('signs the user out', async () => {
    mockGetSettings.mockResolvedValue(settings);
    mockSignOut.mockResolvedValue(undefined);

    await renderYou();
    await fireEvent.press(screen.getByText('Cerrar sesión'));

    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  // P2: Apple exige poder borrar la cuenta desde la app. Dos confirmaciones;
  // sólo la segunda borra, y si el servidor falla no se cierra la sesión.
  describe('eliminar la cuenta', () => {
    type AlertButton = { text?: string; onPress?: () => void };
    let alerts: { title: string; buttons: AlertButton[] }[];

    beforeEach(() => {
      alerts = [];
      mockDeleteAccount.mockReset();
      mockSignOut.mockReset().mockResolvedValue(undefined);
      mockForgetDevice.mockReset().mockResolvedValue(undefined);
      mockGetSettings.mockResolvedValue(settings);
      jest.spyOn(Alert, 'alert').mockImplementation((title, _message, buttons) => {
        alerts.push({ title, buttons: (buttons ?? []) as AlertButton[] });
      });
    });

    async function pressAlertButton(index: number, text: string) {
      await act(async () => {
        alerts[index].buttons.find((button) => button.text === text)?.onPress?.();
      });
    }

    it('pide dos confirmaciones y después borra y cierra la sesión', async () => {
      mockDeleteAccount.mockResolvedValue(undefined);
      await renderYou();

      await fireEvent.press(screen.getByText('Eliminar cuenta'));
      expect(alerts[0].title).toBe('¿Eliminar tu cuenta?');
      expect(mockDeleteAccount).not.toHaveBeenCalled();

      await pressAlertButton(0, 'Continuar');
      expect(alerts[1].title).toBe('Última confirmación');
      expect(mockDeleteAccount).not.toHaveBeenCalled();

      await pressAlertButton(1, 'Eliminar mi cuenta');
      expect(mockDeleteAccount).toHaveBeenCalledTimes(1);
      expect(mockForgetDevice).toHaveBeenCalled();
      expect(mockSignOut).toHaveBeenCalled();
    });

    it('«Cancelar» en cualquiera de los dos pasos no borra', async () => {
      await renderYou();
      await fireEvent.press(screen.getByText('Eliminar cuenta'));
      await pressAlertButton(0, 'Cancelar');
      expect(alerts).toHaveLength(1);

      await fireEvent.press(screen.getByText('Eliminar cuenta'));
      await pressAlertButton(1, 'Continuar');
      await pressAlertButton(2, 'Cancelar');
      expect(mockDeleteAccount).not.toHaveBeenCalled();
    });

    it('si el borrado falla, lo dice y no cierra la sesión', async () => {
      mockDeleteAccount.mockRejectedValue(
        Object.assign(new Error('500'), {
          userMessage: 'No se ha podido borrar la cuenta. No se ha borrado nada; inténtalo de nuevo.',
        }),
      );
      await renderYou();
      await fireEvent.press(screen.getByText('Eliminar cuenta'));
      await pressAlertButton(0, 'Continuar');
      await pressAlertButton(1, 'Eliminar mi cuenta');

      expect(screen.getByText('No se ha podido borrar la cuenta. No se ha borrado nada; inténtalo de nuevo.')).toBeTruthy();
      expect(mockSignOut).not.toHaveBeenCalled();
    });
  });

  // P3: Progreso no tenía pestaña ni botón de volver; ahora vive dentro de Tú.
  it('«Tu progreso» abre Progreso dentro de Tú', async () => {
    mockGetSettings.mockResolvedValue(settings);
    await renderYou();

    await fireEvent.press(screen.getByText('Tu progreso'));
    expect(mockPush).toHaveBeenLastCalledWith('/you/progress');
  });

  it('enlaza la política de privacidad y los términos', async () => {
    mockGetSettings.mockResolvedValue(settings);
    await renderYou();

    await fireEvent.press(screen.getByText('Política de privacidad'));
    expect(mockPush).toHaveBeenLastCalledWith('/legal/privacidad?from=you');
    await fireEvent.press(screen.getByText('Términos de uso'));
    expect(mockPush).toHaveBeenLastCalledWith('/legal/terminos?from=you');
  });

  it('shows hero stats from the dashboard', async () => {
    mockGetSettings.mockResolvedValue(settings);

    await renderYou();

    expect(screen.getByText('47')).toBeTruthy();
    expect(screen.getByText('palabras dominadas')).toBeTruthy();
    expect(screen.getByText('HSK 2 · 82% de aciertos')).toBeTruthy();
  });

  it('shows hero without accuracy when dashboard has no accuracy', async () => {
    mockGetSettings.mockResolvedValue(settings);
    mockGetDashboard.mockResolvedValue({
      cards: { by_status: { mastered: 12 } },
      exercise_stats: { accuracy: null },
    });

    await renderYou();

    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getByText('HSK 2')).toBeTruthy();
  });

  it('degrades gracefully when dashboard fetch fails', async () => {
    mockGetSettings.mockResolvedValue(settings);
    mockGetDashboard.mockRejectedValue(new Error('Network error'));

    await renderYou();

    // Hero shows fallback dash and level without crashing
    expect(screen.getByText('—')).toBeTruthy();
    expect(screen.getByText('HSK 2')).toBeTruthy();
    // Settings still load fine
    expect(screen.getByText('Tarjetas nuevas al día: 10')).toBeTruthy();
  });

  it('muestra el hanzi en la lista de leeches, no el id interno', async () => {
    mockGetSettings.mockResolvedValue(settings);
    mockGetLeechStates.mockResolvedValue([{
      id: 'state-1',
      target_kind: 'word',
      target_id: 42,
      skill: 'recognition',
      lapses: 8,
      word: { hanzi: '学', pinyin: 'xué', meaning_es: 'estudiar', meaning_en: 'to study' },
    }]);

    await renderYou();

    expect(screen.getByText('学 · 8 fallos')).toBeTruthy();
    expect(screen.queryByText('Palabra 42 · 8 fallos')).toBeNull();
  });

  it('limpia el leech al reactivarlo, en vez de cambiar una suspensión inexistente', async () => {
    mockGetSettings.mockResolvedValue(settings);
    mockClearLeech.mockResolvedValue(undefined);
    mockGetLeechStates.mockResolvedValue([{
      id: 'state-1',
      target_kind: 'word',
      target_id: 42,
      skill: 'recognition',
      lapses: 8,
      word: { hanzi: '学', pinyin: 'xué', meaning_es: 'estudiar', meaning_en: 'to study' },
    }]);

    await renderYou();
    await fireEvent.press(screen.getByRole('button', { name: 'Reactivar' }));

    expect(mockClearLeech).toHaveBeenCalledWith({
      target_kind: 'word',
      target_id: 42,
      skill: 'recognition',
    });
    expect(mockSetSkillSuspended).not.toHaveBeenCalled();
  });
});
