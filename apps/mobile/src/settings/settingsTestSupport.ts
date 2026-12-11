/**
 * Mocks compartidos por los tests de Tú, Plan de estudio, Ajustes y las pantallas de
 * ajustes de Repasos. Cada test los conecta con
 * `jest.mock('../lib/data', () => require('../settings/settingsTestSupport').dataModule)`.
 */
import { useEffect } from 'react';

export const mocks = {
  getSettings: jest.fn(),
  updateSettings: jest.fn(),
  getDashboard: jest.fn(),
  getLeechStates: jest.fn(),
  clearLeech: jest.fn(),
  setCurrentLevel: jest.fn(),
  deleteAccount: jest.fn(),
  push: jest.fn(),
  signOut: jest.fn(),
  forgetDevice: jest.fn(),
  setPreference: jest.fn(),
  updateReviewSettings: jest.fn(),
  loadReminderPrefs: jest.fn(),
};

export const BASE_SETTINGS = {
  user_id: 'user-1',
  theme: 'light',
  support_language: 'es',
  current_level: 2,
  new_cards_per_day: 10,
  review_limit_per_day: 200,
  session_size: 20,
  request_retention: 0.9,
  card_order: 'due',
  goal: 'learn',
  exam_level: null,
  exam_date: null,
};

export function resetMocks() {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.getSettings.mockResolvedValue(BASE_SETTINGS);
  mocks.getDashboard.mockResolvedValue({
    cards: { by_status: { mastered: 47 } },
    exercise_stats: { accuracy: 82 },
  });
  mocks.getLeechStates.mockResolvedValue([]);
  mocks.loadReminderPrefs.mockResolvedValue({ enabled: false, time: '19:00' });
  mocks.signOut.mockResolvedValue(undefined);
  mocks.forgetDevice.mockResolvedValue(undefined);
}

export const dataModule = {
  getData: () => ({
    settings: {
      getSettings: () => mocks.getSettings(),
      updateSettings: (input: unknown) => mocks.updateSettings(input),
    },
    stats: { getDashboard: () => mocks.getDashboard() },
    account: { deleteAccount: () => mocks.deleteAccount() },
    level: { setCurrentLevel: (level: number) => mocks.setCurrentLevel(level) },
    skills: {
      getLeechStates: (skill: string) => mocks.getLeechStates(skill),
      clearLeech: (input: unknown) => mocks.clearLeech(input),
    },
  }),
};

export const routerModule = {
  useRouter: () => ({ push: mocks.push }),
  // Las pantallas releen los ajustes al recibir el foco: otra pantalla pudo cambiarlos.
  useFocusEffect: (callback: () => void | (() => void)) => {
    useEffect(callback, [callback]);
  },
};

export const offlineModule = {
  useOfflineReview: () => ({ updateReviewSettings: mocks.updateReviewSettings }),
};

export const sessionModule = {
  useSession: () => ({
    session: { user: { id: 'user-1', email: 'learner@example.com' } },
    loading: false,
    signOut: () => mocks.signOut(),
    forgetDevice: () => mocks.forgetDevice(),
  }),
};

export const themeModule = {
  useTheme: () => ({
    scheme: 'light',
    preference: 'light',
    setPreference: mocks.setPreference,
    colors: {
      bg: '#ffffff',
      surface: '#f9fafb',
      text: '#111827',
      textMuted: '#6b7280',
      border: '#e5e7eb',
      vermilion: '#e23d28',
      gold: '#d4a017',
      onAccent: '#ffffff',
      onAccentMuted: '#ffffffcc',
    },
  }),
};

export const remindersModule = {
  loadReminderPrefs: () => mocks.loadReminderPrefs(),
  notificationsAllowed: async () => true,
  enableReminders: async () => 'enabled',
  disableReminders: async () => undefined,
  sendTestReminder: async () => true,
};
