export type EntryRoute = '/welcome' | '/sign-in' | '/onboarding';

/**
 * Adónde mandar a quien abre la app, o null si puede seguir.
 *
 * - Sin sesión, una instalación nueva ve la bienvenida y no «Hola de nuevo»,
 *   que es para quien ya tuvo cuenta en este dispositivo.
 * - Con sesión, quien no ha terminado el onboarding va a él. Si no se sabe
 *   (onboarded === null, p. ej. sin red), se deja pasar: atrapar en el
 *   onboarding a un usuario existente es peor que no enseñárselo a uno nuevo.
 */
export function entryRedirect({
  session,
  knownDevice,
  onboarded,
}: {
  session: boolean;
  knownDevice: boolean;
  onboarded: boolean | null;
}): EntryRoute | null {
  if (!session) return knownDevice ? '/sign-in' : '/welcome';
  return onboarded === false ? '/onboarding' : null;
}
