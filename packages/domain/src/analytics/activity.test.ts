import { describe, expect, it } from 'vitest';
import { activityGrid, activityLevel } from './activity';

// Jueves 10 de diciembre de 2026.
const TODAY = '2026-12-10';

describe('activityLevel', () => {
  it('reparte la actividad del día en cinco intensidades', () => {
    expect([0, 1, 9, 10, 24, 25, 49, 50, 300].map(activityLevel)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
});

describe('activityGrid', () => {
  it('doce columnas de lunes a domingo, la última con hoy', () => {
    const grid = activityGrid([], TODAY);
    expect(grid.weeks).toHaveLength(12);
    for (const week of grid.weeks) expect(week).toHaveLength(7);
    const last = grid.weeks[11];
    expect(last[0].date).toBe('2026-12-07'); // lunes
    expect(last[3]).toMatchObject({ date: '2026-12-10', future: false });
    expect(last[4]).toMatchObject({ date: '2026-12-11', future: true });
    expect(grid.weeks[0][0].date).toBe('2026-09-21');
  });

  it('cuenta los días con estudio y compara la semana con la anterior', () => {
    const grid = activityGrid(
      [
        { date: '2026-12-08', activity: 12 },
        { date: '2026-12-10', activity: 30 },
        { date: '2026-12-01', activity: 5 },
        { date: '2026-12-03', activity: 0 },
        { date: '2026-12-06', activity: 8 },
        { date: '2026-08-01', activity: 99 }, // fuera de la ventana
      ],
      TODAY,
    );

    expect(grid.activeDays).toBe(4);
    expect(grid.thisWeek).toEqual({ activity: 42, days: 2 });
    expect(grid.lastWeek).toEqual({ activity: 13, days: 2 });
    expect(grid.weeks[11][3].level).toBe(3);
    expect(grid.weeks[11][1].level).toBe(2);
  });

  it('suma varias filas del mismo día', () => {
    const grid = activityGrid(
      [
        { date: TODAY, activity: 4 },
        { date: TODAY, activity: 7 },
      ],
      TODAY,
    );
    expect(grid.weeks[11][3].activity).toBe(11);
    expect(grid.activeDays).toBe(1);
  });

  it('el domingo cierra la semana', () => {
    const grid = activityGrid([{ date: '2026-12-13', activity: 3 }], '2026-12-13');
    expect(grid.weeks[11][6]).toMatchObject({ date: '2026-12-13', future: false, level: 1 });
    expect(grid.thisWeek).toEqual({ activity: 3, days: 1 });
  });
});
