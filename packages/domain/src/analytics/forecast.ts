/** Un día de la previsión de repasos, con la fecha local `YYYY-MM-DD`. */
export interface ForecastDay {
  date: string;
  count: number;
}

const pad = (n: number) => String(n).padStart(2, '0');
const localKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * Cuántos repasos vencen cada uno de los próximos `days` días, en días locales.
 * Hoy incluye lo atrasado; lo que vence más allá del último día no cuenta.
 * Los días se cuentan por calendario, así que un cambio de hora no los descuadra.
 */
export function reviewForecast(dues: readonly (string | null | undefined)[], now: Date, days = 7): ForecastDay[] {
  const out: ForecastDay[] = Array.from({ length: days }, (_, i) => ({
    date: localKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)),
    count: 0,
  }));
  const index = new Map(out.map((day, i) => [day.date, i]));
  const today = out[0]?.date;

  for (const due of dues) {
    if (!due) continue;
    const when = new Date(due);
    if (Number.isNaN(when.getTime())) continue;
    const key = localKey(when);
    const i = today !== undefined && key < today ? 0 : index.get(key);
    if (i !== undefined) out[i].count += 1;
  }
  return out;
}
