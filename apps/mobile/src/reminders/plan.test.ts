import { daysBetween, planReminders, reminderText, utcDay } from './plan';

// Jueves 10 de diciembre de 2026, 10:00 hora local.
const NOW = new Date(2026, 11, 10, 10, 0, 0);

describe('planReminders', () => {
  it('«hecho» de otro día del servidor (de madrugada, el de ayer) no quita el aviso de hoy', () => {
    const yesterday = utcDay(new Date(NOW.getTime() - 24 * 60 * 60 * 1000));
    const planned = planReminders('21:30', { doneToday: true, streak: 3, due: 0, statsDay: yesterday }, NOW);
    expect(planned[0].date).toEqual(new Date(2026, 11, 10, 21, 30, 0));
  });

  it('«hecho» del día del servidor en que cae el aviso lo quita', () => {
    const statsDay = utcDay(new Date(2026, 11, 10, 21, 30, 0));
    const planned = planReminders('21:30', { doneToday: true, streak: 3, due: 0, statsDay }, NOW);
    expect(planned[0].date).toEqual(new Date(2026, 11, 11, 21, 30, 0));
  });

  it('«hoy ya cuenta para la racha» sólo si la actividad es del día del aviso', () => {
    const yesterday = utcDay(new Date(NOW.getTime() - 24 * 60 * 60 * 1000));
    const [first] = planReminders(
      '21:30',
      { doneToday: false, activeToday: true, streak: 3, due: 0, statsDay: yesterday },
      NOW,
    );
    expect(first.body).toBe('Haz la sesión de hoy para no perder la racha.');
  });

  it('programa un aviso al día a la hora elegida durante la semana', () => {
    const planned = planReminders('19:00', { doneToday: false, streak: 0, due: 0 }, NOW);
    expect(planned).toHaveLength(7);
    expect(planned[0].date).toEqual(new Date(2026, 11, 10, 19, 0, 0));
    expect(planned[6].date).toEqual(new Date(2026, 11, 16, 19, 0, 0));
  });

  it('si ya hizo la sesión de hoy, empieza mañana', () => {
    const planned = planReminders('19:00', { doneToday: true, streak: 3, due: 0 }, NOW);
    expect(planned[0].date).toEqual(new Date(2026, 11, 11, 19, 0, 0));
    expect(planned).toHaveLength(6);
  });

  it('si la hora de hoy ya pasó, empieza mañana', () => {
    const planned = planReminders('08:00', { doneToday: false, streak: 0, due: 0 }, NOW);
    expect(planned[0].date).toEqual(new Date(2026, 11, 11, 8, 0, 0));
  });

  it('pasado el examen sigue avisando, sin la cuenta atrás', () => {
    const planned = planReminders(
      '21:30',
      { doneToday: false, streak: 0, due: 0, examDate: '2026-12-12', examLevel: 2 },
      NOW,
    );
    expect(planned.map((item) => item.date.getDate())).toEqual([10, 11, 12, 13, 14, 15, 16]);
    const after = planned[3];
    expect(after).toEqual({ date: after.date, ...reminderText({ doneToday: false, streak: 0, due: 0 }, 3, after.date) });
  });
});

describe('reminderText', () => {
  it('si hoy ya hubo actividad, no dice que la racha esté en peligro', () => {
    const { body } = reminderText({ doneToday: false, activeToday: true, streak: 6, due: 0 }, 0, NOW);
    expect(body).toBe('Hoy ya cuenta para la racha: te queda terminar el plan.');
  });

  it('hoy, con racha y repasos, dice qué se pierde y qué hay', () => {
    expect(reminderText({ doneToday: false, streak: 5, due: 12 }, 0, NOW)).toEqual({
      title: 'Llevas 5 días de racha',
      body: 'Tienes 12 tarjetas por repasar. Haz la sesión de hoy para no perder la racha.',
    });
  });

  it('en singular con un día y una tarjeta', () => {
    expect(reminderText({ doneToday: false, streak: 1, due: 1 }, 0, NOW).title).toBe('Llevas 1 día de racha');
    expect(reminderText({ doneToday: false, streak: 1, due: 1 }, 0, NOW).body).toMatch(/^Tienes 1 tarjeta por repasar\./);
  });

  it('los días siguientes, sin datos que puedan cambiar, un aviso sereno', () => {
    expect(reminderText({ doneToday: false, streak: 5, due: 12 }, 2, NOW)).toEqual({
      title: 'Tu sesión de chino de hoy',
      body: 'Unos minutos bastan para seguir avanzando.',
    });
  });

  it('con examen, cuenta los días que quedan desde el día del aviso', () => {
    const context = { doneToday: false, streak: 0, due: 0, examDate: '2026-12-20', examLevel: 2 };
    expect(reminderText(context, 0, new Date(2026, 11, 10, 19)).body).toBe(
      'Quedan 10 días para tu examen de HSK 2.',
    );
    expect(reminderText(context, 9, new Date(2026, 11, 19, 19)).body).toBe('Mañana es tu examen de HSK 2.');
    expect(reminderText(context, 10, new Date(2026, 11, 20, 19)).body).toBe('Hoy es tu examen de HSK 2. ¡Suerte!');
  });
});

describe('daysBetween', () => {
  it('cuenta días de calendario, sin importar la hora', () => {
    expect(daysBetween(new Date(2026, 11, 10, 23, 59), '2026-12-11')).toBe(1);
    expect(daysBetween(new Date(2026, 11, 10, 0, 1), '2026-12-10')).toBe(0);
    expect(daysBetween(new Date(2026, 11, 10), 'no es fecha')).toBeNull();
  });
});
