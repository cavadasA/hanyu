import { describe, expect, it, vi } from 'vitest';
import { handleDeleteAccount } from './handler';

function deps({ user = { id: 'user-1' } as { id: string } | null, deleteError = null as unknown } = {}) {
  return {
    supabase: {
      auth: {
        getUser: vi.fn(async () => ({ data: { user }, error: user ? null : new Error('invalid') })),
        admin: { deleteUser: vi.fn(async () => ({ data: null, error: deleteError })) },
      },
    },
  };
}

function request({ method = 'POST', token = 'jwt' as string | null, body = { confirm: true } as unknown } = {}) {
  return new Request('https://functions.local/delete-account', {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });
}

describe('handleDeleteAccount', () => {
  it('responde al preflight con CORS', async () => {
    const response = await handleDeleteAccount(request({ method: 'OPTIONS' }), deps());
    expect(response.status).toBe(200);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('sólo admite POST', async () => {
    const response = await handleDeleteAccount(request({ method: 'GET' }), deps());
    expect(response.status).toBe(405);
  });

  it('sin token no borra nada', async () => {
    const d = deps();
    const response = await handleDeleteAccount(request({ token: null }), d);
    expect(response.status).toBe(401);
    expect(d.supabase.auth.admin.deleteUser).not.toHaveBeenCalled();
  });

  it('con un token que no es de nadie no borra nada', async () => {
    const d = deps({ user: null });
    const response = await handleDeleteAccount(request(), d);
    expect(response.status).toBe(401);
    expect(d.supabase.auth.admin.deleteUser).not.toHaveBeenCalled();
  });

  it('un POST sin confirm: true no borra nada', async () => {
    const d = deps();
    const response = await handleDeleteAccount(request({ body: {} }), d);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'confirm_required' });
    expect(d.supabase.auth.admin.deleteUser).not.toHaveBeenCalled();
  });

  it('borra el usuario del token, y sólo ese', async () => {
    const d = deps();
    const response = await handleDeleteAccount(request(), d);
    expect(d.supabase.auth.getUser).toHaveBeenCalledWith('jwt');
    expect(d.supabase.auth.admin.deleteUser).toHaveBeenCalledWith('user-1');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: true });
  });

  it('si el borrado falla, lo dice', async () => {
    const response = await handleDeleteAccount(request(), deps({ deleteError: new Error('db') }));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'delete_failed' });
  });
});
