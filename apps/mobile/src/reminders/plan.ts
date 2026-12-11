/**
 * Qué avisos programar y qué dicen. Puro: sin notificaciones ni almacenamiento.
 *
 * Los avisos locales no pueden calcular nada al saltar, así que se programan uno a
 * uno para los próximos días cada vez que se abre Hoy. El de hoy dice la racha y
 * los repasos que hay ahora; los de los días siguientes no, porque eso cambia.
 * Si ya se hizo la sesión de hoy, hoy no se avisa.
 */

export const REMINDER_TIMES = ['08:00', '13:00', '19:00', '21:30'] as const;
export type ReminderTime = (typeof REMINDER_TIMES)[number];

export interface ReminderContext {
  /** Ya completó el plan de hoy. */
  doneToday: boolean;
  /** Ya hizo algo hoy (repasos, ejercicios o lectura): la racha de hoy ya cuenta. */
  activeToday?: boolean;
  /**
   * Día (AAAA-MM-DD, en UTC) al que se refieren `doneToday` y `activeToday`: el
   * servidor cuenta los días en UTC. Sólo se dan por hechos los avisos que caen en
   * ese día UTC. Sin él, el aviso de hoy.
   */
  statsDay?: string;
  /** Racha actual, en días. */
  streak: number;
  /** Tarjetas pendientes ahora. */
  due: number;
  /** Fecha del examen (AAAA-MM-DD), sólo si el objetivo es el examen. */
  examDate?: string | null;
  examLevel?: number | null;
}

export interface PlannedReminder {
  date: Date;
  title: string;
  body: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** AAAA-MM-DD del día UTC de `date`, como guarda los días el servidor. */
export function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Días de calendario desde `from` hasta `isoDate` (AAAA-MM-DD), o null si no es fecha. */
export function daysBetween(from: Date, isoDate: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return null;
  const target = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const start = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  return Math.round((target - start) / DAY_MS);
}

/** «Quedan 9 días para tu examen de HSK 2.», o null si no hay examen por delante. */
export function examCountdownText(examDays: number | null, examLevel?: number | null): string | null {
  if (examDays === null || examDays < 0) return null;
  const exam = examLevel ? `tu examen de HSK ${examLevel}` : 'tu examen';
  if (examDays === 0) return `Hoy es ${exam}. ¡Suerte!`;
  if (examDays === 1) return `Mañana es ${exam}.`;
  return `Quedan ${examDays} días para ${exam}.`;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Título y texto del aviso que salta `offset` días después de hoy, en `date`. */
export function reminderText(
  context: ReminderContext,
  offset: number,
  date: Date,
): { title: string; body: string } {
  const lines: string[] = [];
  const today = offset === 0;

  if (today && context.due > 0) {
    lines.push(`Tienes ${plural(context.due, 'tarjeta', 'tarjetas')} por repasar.`);
  }
  if (today && context.streak > 0) {
    lines.push(
      context.activeToday
        ? 'Hoy ya cuenta para la racha: te queda terminar el plan.'
        : 'Haz la sesión de hoy para no perder la racha.',
    );
  }

  const examDays = context.examDate ? daysBetween(date, context.examDate) : null;
  const countdown = examCountdownText(examDays, context.examLevel);
  if (countdown) lines.push(countdown);

  if (lines.length === 0) lines.push('Unos minutos bastan para seguir avanzando.');

  const title =
    today && context.streak > 0
      ? `Llevas ${plural(context.streak, 'día', 'días')} de racha`
      : 'Tu sesión de chino de hoy';

  return { title, body: lines.join(' ') };
}

/** Los avisos de los próximos `days` días a la hora `time`, en hora local. */
export function planReminders(
  time: ReminderTime,
  context: ReminderContext,
  now: Date,
  days = 7,
): PlannedReminder[] {
  const [hour, minute] = time.split(':').map(Number);
  const planned: PlannedReminder[] = [];

  for (let offset = 0; offset < days; offset += 1) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hour, minute, 0, 0);
    if (date.getTime() <= now.getTime()) continue;
    // «Hecho» vale para el día del servidor: de madrugada, lo de ayer no anula el aviso de hoy.
    const covered = context.statsDay ? utcDay(date) === context.statsDay : offset === 0;
    if (covered && context.doneToday) continue;
    // Pasado el examen, el aviso sigue (la persona sigue estudiando), sin cuenta atrás.
    const examDays = context.examDate ? daysBetween(date, context.examDate) : null;
    const forDay = {
      ...context,
      activeToday: covered && context.activeToday === true,
      ...(examDays !== null && examDays < 0 ? { examDate: null, examLevel: null } : {}),
    };
    planned.push({ date, ...reminderText(forDay, offset, date) });
  }

  return planned;
}
