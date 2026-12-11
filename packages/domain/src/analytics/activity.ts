/**
 * Constancia: los días con estudio de las últimas semanas, como un calendario de
 * columnas (semanas, de lunes a domingo) y la comparación con la semana pasada.
 * La actividad de un día es lo que cuenta el dashboard: tarjetas repasadas +
 * ejercicios + lecturas.
 */

export interface ActivityDay {
  /** AAAA-MM-DD, en el día local del usuario. */
  date: string;
  activity: number;
}

export type ActivityLevel = 0 | 1 | 2 | 3 | 4;

export interface ActivityCell {
  date: string;
  activity: number;
  level: ActivityLevel;
  /** Después de hoy: hueco vacío al final de la última semana. */
  future: boolean;
}

export interface WeekTotal {
  activity: number;
  days: number;
}

export interface ActivityGrid {
  /** Semanas de la más antigua a la actual; cada una de lunes a domingo. */
  weeks: ActivityCell[][];
  /** Días con algo de estudio en toda la ventana. */
  activeDays: number;
  thisWeek: WeekTotal;
  lastWeek: WeekTotal;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function parse(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

function format(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function activityLevel(activity: number): ActivityLevel {
  if (activity <= 0) return 0;
  if (activity < 10) return 1;
  if (activity < 25) return 2;
  if (activity < 50) return 3;
  return 4;
}

export function activityGrid(days: readonly ActivityDay[], today: string, weeks = 12): ActivityGrid {
  const byDate = new Map<string, number>();
  for (const day of days) {
    const key = day.date.slice(0, 10);
    byDate.set(key, (byDate.get(key) ?? 0) + Math.max(0, Number(day.activity) || 0));
  }

  const todayMs = parse(today);
  const weekday = (new Date(todayMs).getUTCDay() + 6) % 7; // lunes = 0
  const thisMonday = todayMs - weekday * DAY_MS;
  const firstMonday = thisMonday - (weeks - 1) * 7 * DAY_MS;

  const grid: ActivityCell[][] = [];
  let activeDays = 0;
  for (let w = 0; w < weeks; w += 1) {
    const week: ActivityCell[] = [];
    for (let d = 0; d < 7; d += 1) {
      const ms = firstMonday + (w * 7 + d) * DAY_MS;
      const date = format(ms);
      const future = ms > todayMs;
      const activity = future ? 0 : (byDate.get(date) ?? 0);
      if (activity > 0) activeDays += 1;
      week.push({ date, activity, level: activityLevel(activity), future });
    }
    grid.push(week);
  }

  const total = (week: ActivityCell[] | undefined): WeekTotal => ({
    activity: (week ?? []).reduce((sum, cell) => sum + cell.activity, 0),
    days: (week ?? []).filter((cell) => cell.activity > 0).length,
  });

  return {
    weeks: grid,
    activeDays,
    thisWeek: total(grid[weeks - 1]),
    lastWeek: total(grid[weeks - 2]),
  };
}
