import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { getData } from '../lib/data';
import { planReminders, REMINDER_TIMES, reminderText, utcDay, type ReminderContext, type ReminderTime } from './plan';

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
/**
 * Días que se dejan programados. Sólo el de hoy habla de racha y repasos; los demás
 * son genéricos, así que pueden ir lejos: quien deja de abrir la app (a quien más
 * falta le hace) sigue recibiéndolo cuatro semanas. iOS admite 64 pendientes.
 */
const HORIZON_DAYS = 28;

/**
 * Lo último que supo Hoy. Se guarda con su `statsDay` (el día UTC del servidor), así
 * «ya hecha» sólo cuenta para los avisos de ese día. Uno guardado sin él (versión
 * anterior) no sabe de qué día es: no se da nada por hecho.
 */
async function storedContext(): Promise<ReminderContext> {
  const stored = JSON.parse((await AsyncStorage.getItem(CONTEXT_KEY)) ?? 'null') as ReminderContext | null;
  if (!stored) return EMPTY_CONTEXT;
  return stored.statsDay ? stored : { ...stored, doneToday: false, activeToday: false };
}

/** `now` corrido lo que ha pasado desde `since`: tras esperar a la red o a la cola, la hora real. */
const advanced = (now: Date, since: number) => new Date(now.getTime() + Math.max(0, Date.now() - since));

// Una sincronización detrás de otra: Hoy la lanza al enfocarse y al volver la app
// a primer plano, y dos a la vez dejaban los avisos programados dos veces.
let queue: Promise<void> = Promise.resolve();

/** Pone una tarea de avisos en la cola, detrás de las que ya hay. Nunca rechaza. */
function enqueue(task: () => Promise<void>): Promise<void> {
  const run = queue.then(task).catch((error) => console.warn('[reminders]', error));
  queue = run;
  return run;
}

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

export function syncReminders(context?: ReminderContext, now: Date = new Date()): Promise<void> {
  const enqueuedAt = Date.now();
  return enqueue(() => syncNow(context, advanced(now, enqueuedAt)));
}

async function syncNow(context: ReminderContext | undefined, now: Date): Promise<void> {
  const startedAt = Date.now();
  try {
    const fresh = context ? { ...context, statsDay: context.statsDay ?? utcDay(now) } : undefined;
    if (fresh) await AsyncStorage.setItem(CONTEXT_KEY, JSON.stringify(fresh));
    const known = fresh ?? (await storedContext());

    // Todo lo que tarda (permiso, ajustes por red) antes de cancelar: así no queda
    // un rato sin ningún aviso programado.
    const prefs = await loadReminderPrefs();
    const allowed = prefs.enabled && (await Notifications.getPermissionsAsync()).granted;
    const planned = allowed ? planReminders(prefs.time, { ...known, ...(await examContext()) }, now, HORIZON_DAYS) : [];

    await Notifications.cancelAllScheduledNotificationsAsync();
    // Lo calculado puede llevar unos segundos de retraso: lo que ya ha pasado no se
    // programa (iOS lo enseñaría al momento), y un aviso que falla no tumba los demás.
    const cutoff = advanced(now, startedAt).getTime();
    for (const reminder of planned) {
      if (reminder.date.getTime() <= cutoff) continue;
      try {
        await Notifications.scheduleNotificationAsync({
          content: { title: reminder.title, body: reminder.body, data: { url: '/today' } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminder.date },
        });
      } catch (error) {
        console.warn('[reminders] no se pudo programar un aviso:', error);
      }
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
/** Cuándo salió el último aviso de prueba: hasta que llega, salir de la app no lo cancela. */
let testSentAt = Number.NEGATIVE_INFINITY;
const TEST_GRACE_MS = 15_000;

export async function sendTestReminder(now: Date = new Date()): Promise<boolean> {
  try {
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) return false;
    testSentAt = now.getTime();
    const known = await storedContext();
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

/** Lo que hace falta de Hoy y del panel para saber qué decir en el aviso. */
export interface TodaySnapshot {
  progress?: { total_blocks?: number; completed_blocks?: number } | null;
  flashcards?: { due?: number; completed?: number } | null;
  exercises?: { completed?: number } | null;
  reading?: { completed?: number } | null;
}

export function contextFromToday(today: TodaySnapshot, streak: number): ReminderContext {
  const blocksTotal = today.progress?.total_blocks ?? 0;
  return {
    doneToday: blocksTotal > 0 && (today.progress?.completed_blocks ?? 0) >= blocksTotal,
    activeToday:
      (today.flashcards?.completed ?? 0) > 0 ||
      (today.exercises?.completed ?? 0) > 0 ||
      (today.reading?.completed ?? 0) > 0,
    streak,
    due: today.flashcards?.due ?? 0,
  };
}

/**
 * Rehace los avisos preguntando al servidor cómo va hoy. Se lanza al salir de la
 * app: quien termina el plan en Repasos o en una lectura y cierra sin volver a Hoy
 * ya no recibe esa noche el aviso de «haz la sesión».
 */
export async function refreshReminders(now: Date = new Date()): Promise<void> {
  try {
    // Quien pulsa «Probar el aviso» suele salir de la app para verlo: no se cancela.
    if (now.getTime() - testSentAt < TEST_GRACE_MS) return;
    if (!(await loadReminderPrefs()).enabled) return;
    const askedAt = Date.now();
    const data = getData();
    const [today, dashboard] = await Promise.all([
      data.today.getToday() as Promise<TodaySnapshot>,
      data.stats.getDashboard() as Promise<{ streak?: { current?: number } | null }>,
    ]);
    // El día de los datos es el del servidor en el momento de pedirlos.
    const context = { ...contextFromToday(today, dashboard.streak?.current ?? 0), statsDay: utcDay(now) };
    await syncReminders(context, advanced(now, askedAt));
  } catch (error) {
    console.warn('No se pudieron actualizar los recordatorios', error);
  }
}

/** Si las notificaciones de Hanyu están permitidas (se pueden quitar en Ajustes en cualquier momento). */
export async function notificationsAllowed(): Promise<boolean> {
  try {
    return (await Notifications.getPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/**
 * Al salir de la cuenta (o borrarla) los avisos y su preferencia dejan de ser de
 * nadie: se cancelan y se olvidan, para no seguir avisando con la racha de otro.
 */
// Por la cola, como las sincronizaciones: una que ya leyó «activado» no puede volver
// a programar los avisos después de apagarlos o de salir de la cuenta.
export function resetReminders(): Promise<void> {
  return enqueue(async () => {
    await Notifications.cancelAllScheduledNotificationsAsync().catch(() => undefined);
    await AsyncStorage.multiRemove([PREFS_KEY, CONTEXT_KEY]).catch(() => undefined);
  });
}

export function disableReminders(): Promise<void> {
  return enqueue(async () => {
    const prefs = await loadReminderPrefs();
    await saveReminderPrefs({ ...prefs, enabled: false });
    await Notifications.cancelAllScheduledNotificationsAsync().catch(() => undefined);
  });
}
