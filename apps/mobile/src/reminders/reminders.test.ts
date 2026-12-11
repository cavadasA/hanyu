import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import {
  disableReminders,
  enableReminders,
  loadReminderPrefs,
  refreshReminders,
  resetReminders,
  sendTestReminder,
  syncReminders,
} from './reminders';
import { utcDay } from './plan';

const mockGetSettings = jest.fn();

const mockGetToday = jest.fn();
const mockGetDashboard = jest.fn();
jest.mock('../lib/data', () => ({
  getData: () => ({
    settings: { getSettings: () => mockGetSettings() },
    today: { getToday: () => mockGetToday() },
    stats: { getDashboard: () => mockGetDashboard() },
  }),
}));

const notifications = Notifications as jest.Mocked<typeof Notifications>;
const NOW = new Date(2026, 11, 10, 10, 0, 0);

function permission(granted: boolean) {
  return { granted } as Awaited<ReturnType<typeof Notifications.getPermissionsAsync>>;
}

describe('recordatorio diario', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    mockGetSettings.mockResolvedValue({ goal: 'learn' });
    notifications.getPermissionsAsync.mockResolvedValue(permission(false));
    notifications.requestPermissionsAsync.mockResolvedValue(permission(false));
  });

  it('empieza desactivado, a las 19:00', async () => {
    expect(await loadReminderPrefs()).toEqual({ enabled: false, time: '19:00' });
  });

  it('si se niega el permiso, no queda activado ni programa nada', async () => {
    expect(await enableReminders('21:30', NOW)).toBe('denied');
    expect(await loadReminderPrefs()).toEqual({ enabled: false, time: '21:30' });
    expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('dos sincronizaciones a la vez no dejan los avisos programados dos veces', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(permission(true));
    await enableReminders('19:00', NOW);
    const events: string[] = [];
    notifications.cancelAllScheduledNotificationsAsync.mockImplementation(async () => {
      events.push('cancelar');
    });
    notifications.scheduleNotificationAsync.mockImplementation(async () => {
      events.push('programar');
      return 'id';
    });

    await Promise.all([syncReminders({ doneToday: false, streak: 1, due: 2 }, NOW), syncReminders(undefined, NOW)]);
    const round = ['cancelar', ...Array(28).fill('programar')];
    expect(events).toEqual([...round, ...round]);
  });

  it('«ya hecha» sólo vale el día en que se supo', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(permission(true));
    await syncReminders({ doneToday: true, streak: 3, due: 0 }, NOW);
    const nextMorning = new Date(2026, 11, 11, 10, 0, 0);
    await enableReminders('19:00', nextMorning);
    const first = notifications.scheduleNotificationAsync.mock.calls[0][0];
    expect((first.trigger as { date: Date }).date).toEqual(new Date(2026, 11, 11, 19, 0, 0));
  });

  it('al salir de la app, si el plan ya está hecho, esta noche no avisa', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(permission(true));
    await enableReminders('19:00', NOW);
    notifications.scheduleNotificationAsync.mockClear();
    mockGetToday.mockResolvedValue({
      progress: { total_blocks: 3, completed_blocks: 3 },
      flashcards: { due: 0, completed: 12 },
    });
    mockGetDashboard.mockResolvedValue({ streak: { current: 4 } });

    await refreshReminders(NOW);
    // «Hecho» es del día del servidor (UTC) en que se preguntó: ningún aviso cae en él.
    const dates = notifications.scheduleNotificationAsync.mock.calls.map(
      ([request]) => (request.trigger as { date: Date }).date,
    );
    expect(dates.length).toBeGreaterThan(0);
    expect(dates.filter((date) => utcDay(date) === utcDay(NOW))).toEqual([]);
  });

  it('salir de la app justo después de probar el aviso no lo cancela', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(permission(true));
    await enableReminders('19:00', NOW);
    const later = new Date(NOW.getTime() + 60 * 60 * 1000);
    await sendTestReminder(later);
    notifications.cancelAllScheduledNotificationsAsync.mockClear();

    await refreshReminders(new Date(later.getTime() + 2000));
    expect(notifications.cancelAllScheduledNotificationsAsync).not.toHaveBeenCalled();
  });

  it('con el recordatorio apagado, salir de la app no pregunta al servidor', async () => {
    await refreshReminders(NOW);
    expect(mockGetToday).not.toHaveBeenCalled();
  });

  it('al salir de la cuenta se cancelan los avisos y se olvida la preferencia', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(permission(true));
    await enableReminders('21:30', NOW);
    notifications.cancelAllScheduledNotificationsAsync.mockClear();

    await resetReminders();
    expect(notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
    expect(await loadReminderPrefs()).toEqual({ enabled: false, time: '19:00' });
  });

  it('el aviso de prueba sale en segundos con el texto de hoy, sólo con permiso', async () => {
    expect(await sendTestReminder(NOW)).toBe(false);
    expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();

    notifications.getPermissionsAsync.mockResolvedValue(permission(true));
    await syncReminders({ doneToday: true, streak: 4, due: 9 }, NOW);
    expect(await sendTestReminder(NOW)).toBe(true);
    const [{ content, trigger }] = notifications.scheduleNotificationAsync.mock.calls[0];
    expect(content.title).toBe('Llevas 4 días de racha');
    expect(content.body).toContain('Tienes 9 tarjetas por repasar.');
    expect(trigger).toEqual({ type: 'timeInterval', seconds: 5 });
  });

  it('con permiso, programa los avisos de la semana con lo último que supo Hoy', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(permission(true));
    await syncReminders({ doneToday: false, streak: 4, due: 9 }, NOW);
    expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled(); // aún desactivado

    expect(await enableReminders('19:00', NOW)).toBe('enabled');
    expect(notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
    expect(notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(28);
    const first = notifications.scheduleNotificationAsync.mock.calls[0][0];
    expect(first.content.title).toBe('Llevas 4 días de racha');
    expect(first.content.data).toEqual({ url: '/today' });
  });

  it('hecha la sesión de hoy, el primer aviso es mañana y con cuenta atrás si hay examen', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(permission(true));
    mockGetSettings.mockResolvedValue({ goal: 'exam', exam_date: '2026-12-20', exam_level: 2 });
    await enableReminders('19:00', NOW);
    notifications.scheduleNotificationAsync.mockClear();

    // Hecha en el día del servidor en que cae el aviso de esta tarde.
    const statsDay = utcDay(new Date(2026, 11, 10, 19, 0, 0));
    await syncReminders({ doneToday: true, streak: 5, due: 0, statsDay }, NOW);

    const calls = notifications.scheduleNotificationAsync.mock.calls.map(([request]) => request);
    expect(calls).toHaveLength(27); // 28 días menos hoy, que ya está hecho
    expect((calls[0].trigger as { date: Date }).date).toEqual(new Date(2026, 11, 11, 19, 0, 0));
    expect(calls[0].content.body).toBe('Quedan 9 días para tu examen de HSK 2.');
  });

  it('apagarlo mientras se sincroniza no deja avisos programados', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(permission(true));
    await enableReminders('19:00', NOW);
    const events: string[] = [];
    notifications.cancelAllScheduledNotificationsAsync.mockImplementation(async () => {
      events.push('cancelar');
    });
    notifications.scheduleNotificationAsync.mockImplementation(async () => {
      events.push('programar');
      return 'id';
    });
    let grant: ((value: ReturnType<typeof permission>) => void) | null = null;
    notifications.getPermissionsAsync.mockImplementationOnce(() => new Promise((resolve) => (grant = resolve)));

    // La sincronización ya leyó «activado» y espera al permiso cuando se apaga.
    const sync = syncReminders(undefined, NOW);
    while (!grant) await new Promise((resolve) => setTimeout(resolve, 0));
    const off = disableReminders();
    (grant as (value: ReturnType<typeof permission>) => void)(permission(true));
    await Promise.all([sync, off]);

    expect(events[events.length - 1]).toBe('cancelar');
  });

  it('no programa lo que ya ha pasado mientras esperaba', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(permission(true));
    await enableReminders('19:00', NOW);
    notifications.scheduleNotificationAsync.mockClear();
    const realNow = Date.now();
    // El permiso tarda: cuando por fin se programa, ya son 10 horas más tarde (20:00).
    notifications.getPermissionsAsync.mockImplementationOnce(async () => {
      jest.spyOn(Date, 'now').mockReturnValue(realNow + 10 * 60 * 60 * 1000);
      return permission(true);
    });

    await syncReminders(undefined, NOW);
    jest.restoreAllMocks();
    const first = notifications.scheduleNotificationAsync.mock.calls[0][0];
    expect((first.trigger as { date: Date }).date).toEqual(new Date(2026, 11, 11, 19, 0, 0));
  });

  it('un aviso que no se puede programar no impide los demás', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(permission(true));
    await enableReminders('19:00', NOW);
    notifications.scheduleNotificationAsync.mockClear();
    notifications.scheduleNotificationAsync.mockRejectedValueOnce(new Error('lleno'));

    await syncReminders(undefined, NOW);
    expect(notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(28);
  });

  it('al desactivarlo, quita los avisos', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(permission(true));
    await enableReminders('08:00', NOW);
    await disableReminders();
    expect(await loadReminderPrefs()).toEqual({ enabled: false, time: '08:00' });
    expect(notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
  });

  it('un fallo al programar no se propaga', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(permission(true));
    await enableReminders('19:00', NOW);
    notifications.scheduleNotificationAsync.mockRejectedValueOnce(new Error('boom'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await expect(syncReminders({ doneToday: false, streak: 0, due: 0 }, NOW)).resolves.toBeUndefined();
    warn.mockRestore();
  });
});
