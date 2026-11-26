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
