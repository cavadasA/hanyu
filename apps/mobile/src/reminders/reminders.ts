import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { getData } from '../lib/data';
import { planReminders, REMINDER_TIMES, reminderText, type ReminderContext, type ReminderTime } from './plan';

/**
 * Recordatorio diario con avisos locales (sin servidor ni push remoto).
 * La preferencia vive en el dispositivo: el permiso de notificaciones también.
 */

export interface ReminderPrefs {
  enabled: boolean;
  time: ReminderTime;
}

const PREFS_KEY = 'hanyu.reminders.v1';
const CONTEXT_KEY = 'hanyu.reminders.context.v1';
const DEFAULT_PREFS: ReminderPrefs = { enabled: false, time: '19:00' };
const EMPTY_CONTEXT: ReminderContext = { doneToday: false, streak: 0, due: 0 };

export async function loadReminderPrefs(): Promise<ReminderPrefs> {
  try {
    const raw = await AsyncStorage.getItem(PREFS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<ReminderPrefs>) : {};
    return {
      enabled: parsed.enabled === true,
      time: REMINDER_TIMES.includes(parsed.time as ReminderTime) ? (parsed.time as ReminderTime) : DEFAULT_PREFS.time,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

async function saveReminderPrefs(prefs: ReminderPrefs): Promise<void> {
  await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

/** Fecha y nivel del examen, sólo si el objetivo es el examen. */
async function examContext(): Promise<Pick<ReminderContext, 'examDate' | 'examLevel'>> {
  try {
    const settings = (await getData().settings.getSettings()) as {
      goal?: string;
      exam_date?: string | null;
      exam_level?: number | null;
    } | null;
    if (settings?.goal !== 'exam' || !settings.exam_date) return {};
    return { examDate: settings.exam_date, examLevel: settings.exam_level ?? null };
  } catch {
    return {};
  }
}

/**
 * Vuelve a programar los avisos de la semana. Hoy lo llama con lo que sabe (sesión
 * hecha, racha, repasos); sin contexto, usa el último que guardó Hoy.
 * Nunca lanza: un fallo aquí no puede romper la pantalla que lo llama.
 */
export async function syncReminders(context?: ReminderContext, now: Date = new Date()): Promise<void> {
  try {
    if (context) await AsyncStorage.setItem(CONTEXT_KEY, JSON.stringify(context));
    const known =
      context ?? ((JSON.parse((await AsyncStorage.getItem(CONTEXT_KEY)) ?? 'null') as ReminderContext | null) ?? EMPTY_CONTEXT);

    const prefs = await loadReminderPrefs();
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!prefs.enabled) return;

    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) return;

    const planned = planReminders(prefs.time, { ...known, ...(await examContext()) }, now);
    for (const reminder of planned) {
      await Notifications.scheduleNotificationAsync({
        content: { title: reminder.title, body: reminder.body, data: { url: '/today' } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminder.date },
      });
    }
  } catch (error) {
    console.warn('[reminders] no se pudieron programar los avisos:', error);
  }
}

/** Activa el aviso a esa hora. Pide permiso; si se niega, no queda activado. */
export async function enableReminders(time: ReminderTime, now: Date = new Date()): Promise<'enabled' | 'denied'> {
  const current = await Notifications.getPermissionsAsync();
  const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
  if (!granted) {
    await saveReminderPrefs({ enabled: false, time });
    return 'denied';
  }
  await saveReminderPrefs({ enabled: true, time });
  await syncReminders(undefined, now);
  return 'enabled';
}

/**
 * Un aviso de prueba dentro de unos segundos, con el texto que tendría hoy, para ver
 * cómo llega sin esperar a la hora elegida. Devuelve si se pudo programar.
 */
export async function sendTestReminder(now: Date = new Date()): Promise<boolean> {
  try {
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) return false;
    const known =
      (JSON.parse((await AsyncStorage.getItem(CONTEXT_KEY)) ?? 'null') as ReminderContext | null) ?? EMPTY_CONTEXT;
    const { title, body } = reminderText({ ...known, doneToday: false, ...(await examContext()) }, 0, now);
    await Notifications.scheduleNotificationAsync({
      content: { title, body, data: { url: '/today' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5 },
    });
    return true;
  } catch {
    return false;
  }
}

export async function disableReminders(): Promise<void> {
  const prefs = await loadReminderPrefs();
  await saveReminderPrefs({ ...prefs, enabled: false });
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => undefined);
}
