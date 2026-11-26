import { corsHeaders, jsonResponse } from '../_shared/cors.ts';

interface AccountClient {
  auth: {
    getUser(token: string): Promise<{ data: { user: { id: string } | null }; error: unknown }>;
    admin: { deleteUser(id: string): Promise<{ error: unknown }> };
  };
}

export interface DeleteAccountDeps {
  /** Cliente con service role: sólo existe en el servidor. */
  supabase: AccountClient;
}

/**
 * Borra la cuenta de quien firma la petición (P2 de la auditoría UX; Apple lo
 * exige a toda app con registro). Al borrar el usuario de auth caen en cascada
 * profiles y exam_attempt, y de profiles todo lo demás con user_id; el
 * contenido generado compartido se queda sin dueño (on delete set null).
 *
 * Exige { confirm: true } para que un POST accidental no borre nada.
 */
export async function handleDeleteAccount(request: Request, deps: DeleteAccountDeps): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders });
  }
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405);
  }

  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return jsonResponse({ error: 'unauthorized' }, 401);
  }

  const { data, error } = await deps.supabase.auth.getUser(token);
  const userId = data?.user?.id;
  if (error || !userId) {
    return jsonResponse({ error: 'unauthorized' }, 401);
  }

  let body: { confirm?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  if (body?.confirm !== true) {
    return jsonResponse({ error: 'confirm_required' }, 400);
  }

  const { error: deleteError } = await deps.supabase.auth.admin.deleteUser(userId);
  if (deleteError) {
    return jsonResponse({ error: 'delete_failed' }, 500);
  }

  return jsonResponse({ deleted: true });
}
