import type { HanyuClient } from '../client';

const DELETE_FAILED = 'No se ha podido borrar la cuenta. No se ha borrado nada; inténtalo de nuevo.';

/**
 * Pide a la Edge Function delete-account que borre la cuenta y todos sus datos.
 * El borrado lo hace el servidor con la service role; aquí sólo va el JWT.
 */
export async function deleteAccount(client: HanyuClient): Promise<void> {
  const { error } = await (client as any).functions.invoke('delete-account', { body: { confirm: true } });
  if (error) {
    throw Object.assign(new Error(`delete-account: ${String(error?.message ?? error)}`), {
      userMessage: DELETE_FAILED,
    });
  }
}
