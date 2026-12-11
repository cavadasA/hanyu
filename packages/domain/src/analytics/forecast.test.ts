import { describe, expect, it } from 'vitest';
import { reviewForecast } from './forecast';

const NOW = new Date(2026, 11, 11, 16, 40);
const at = (day: number, hour = 9) => new Date(2026, 11, day, hour).toISOString();

describe('reviewForecast', () => {
  it('reparte los repasos por día local y suma lo atrasado a hoy', () => {
    const forecast = reviewForecast([at(1), at(10, 23), at(11, 8), at(11, 22), at(12), at(17, 23)], NOW);
    expect(forecast.map((d) => d.date)).toEqual([
      '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17',
    ]);
    expect(forecast.map((d) => d.count)).toEqual([4, 1, 0, 0, 0, 0, 1]);
  });

  it('ignora lo que vence después del último día y las fechas vacías o rotas', () => {
    const forecast = reviewForecast([at(18), at(31), null, undefined, 'no es fecha'], NOW);
    expect(forecast.reduce((sum, d) => sum + d.count, 0)).toBe(0);
  });

  it('cruza el fin de mes y de año', () => {
    const forecast = reviewForecast([new Date(2027, 0, 2, 10).toISOString()], new Date(2026, 11, 30, 12), 5);
    expect(forecast.map((d) => d.date)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(forecast[3].count).toBe(1);
  });
});
