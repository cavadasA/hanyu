import { describe, expect, it, vi } from 'vitest';
import { getSettings, updateSettings } from './settings';

const row = {
  user_id: 'u1',
  theme: 'light',
  support_language: 'es',
  current_level: 2,
  new_cards_per_day: 10,
  review_limit_per_day: 200,
  session_size: 20,
  request_retention: 0.9,
  card_order: 'due',
  exam_date: null,
};

function clientReturning(result: Record<string, unknown>) {
  const chain: Record<string, any> = {
    then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: result, error: null }).then(resolve),
  };
  for (const method of ['select', 'upsert', 'eq', 'single', 'maybeSingle']) {
    chain[method] = vi.fn(() => chain);
  }
  return {
    client: {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'u1' } }, error: null }) },
      from: vi.fn(() => chain),
    } as any,
    chain,
  };
}

describe('settings repository · onboarding', () => {
  it('devuelve onboarding_completed_at, y null si la fila no lo trae', async () => {
    const { client } = clientReturning(row);
    expect((await getSettings(client)).onboarding_completed_at).toBeNull();

    const done = clientReturning({ ...row, onboarding_completed_at: '2026-11-26T10:00:00.000Z' });
    expect((await getSettings(done.client)).onboarding_completed_at).toBe('2026-11-26T10:00:00.000Z');
  });

  it('onboarding_completed: true guarda la fecha de ahora', async () => {
    const { client, chain } = clientReturning(row);

    await updateSettings({ onboarding_completed: true }, client);

    const payload = chain.upsert.mock.calls[0][0];
    expect(typeof payload.onboarding_completed_at).toBe('string');
    expect(Number.isNaN(Date.parse(payload.onboarding_completed_at))).toBe(false);
  });

  it('pide la columna al leer y al guardar', async () => {
    const { client, chain } = clientReturning(row);

    await updateSettings({ theme: 'dark' }, client);

    for (const call of chain.select.mock.calls) {
      expect(call[0]).toContain('onboarding_completed_at');
    }
  });
});

describe('settings repository · objetivo', () => {
  it('sin goal en la fila da learn y exam_level null', async () => {
    const { client } = clientReturning(row);
    const settings = await getSettings(client);
    expect(settings.goal).toBe('learn');
    expect(settings.exam_level).toBeNull();
  });

  it('normaliza goal inválido a learn y exam_level fuera de rango', async () => {
    const odd = clientReturning({ ...row, goal: 'aprobar', exam_level: 9 });
    const settings = await getSettings(odd.client);
    expect(settings.goal).toBe('learn');
    expect(settings.exam_level).toBeNull();

    const exam = clientReturning({ ...row, goal: 'exam', exam_level: 3 });
    const examSettings = await getSettings(exam.client);
    expect(examSettings.goal).toBe('exam');
    expect(examSettings.exam_level).toBe(3);
  });

  it('guarda goal exam con exam_level 3 y el nivel actual', async () => {
    const { client, chain } = clientReturning(row);

    await updateSettings({ goal: 'exam', exam_level: 3, current_level: 1 }, client);

    const payload = chain.upsert.mock.calls[0][0];
    expect(payload.goal).toBe('exam');
    expect(payload.exam_level).toBe(3);
    expect(payload.current_level).toBe(1);
  });

  it('con goal learn anula exam_level al guardar', async () => {
    const { client, chain } = clientReturning({ ...row, goal: 'exam', exam_level: 2 });

    await updateSettings({ goal: 'learn', exam_level: 3 }, client);

    const payload = chain.upsert.mock.calls[0][0];
    expect(payload.goal).toBe('learn');
    expect(payload.exam_level).toBeNull();
  });

  it('pide goal y exam_level al leer', async () => {
    const { client, chain } = clientReturning(row);
    await getSettings(client);
    expect(chain.select.mock.calls[0][0]).toContain('goal');
    expect(chain.select.mock.calls[0][0]).toContain('exam_level');
  });
});

describe('settings repository · subida de nivel (Plan 16)', () => {
  it('level_up_pending es false si la fila no lo trae y true sólo si es true', async () => {
    expect((await getSettings(clientReturning(row).client)).level_up_pending).toBe(false);
    expect((await getSettings(clientReturning({ ...row, level_up_pending: 'sí' }).client)).level_up_pending).toBe(false);
    expect((await getSettings(clientReturning({ ...row, level_up_pending: true }).client)).level_up_pending).toBe(true);
  });

  it('guarda level_up_pending false al dar el aviso por visto', async () => {
    const { client, chain } = clientReturning({ ...row, level_up_pending: true });
    await updateSettings({ level_up_pending: false }, client);
    expect(chain.upsert.mock.calls[0][0].level_up_pending).toBe(false);
  });

  it('pide level_up_pending al leer', async () => {
    const { client, chain } = clientReturning(row);
    await getSettings(client);
    expect(chain.select.mock.calls[0][0]).toContain('level_up_pending');
  });
});
