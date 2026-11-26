import { describe, expect, it, vi } from 'vitest';
import { deleteAccount } from './account';

function client(result: { data?: unknown; error?: unknown }) {
  return { functions: { invoke: vi.fn(async () => ({ data: result.data ?? null, error: result.error ?? null })) } } as any;
}

describe('deleteAccount', () => {
  it('pide el borrado a la función con la confirmación explícita', async () => {
    const c = client({ data: { deleted: true } });
    await deleteAccount(c);
    expect(c.functions.invoke).toHaveBeenCalledWith('delete-account', { body: { confirm: true } });
  });

  it('si la función falla, avisa de que no se ha borrado nada', async () => {
    const c = client({ error: new Error('500') });
    await expect(deleteAccount(c)).rejects.toMatchObject({
      userMessage: 'No se ha podido borrar la cuenta. No se ha borrado nada; inténtalo de nuevo.',
    });
  });
});
