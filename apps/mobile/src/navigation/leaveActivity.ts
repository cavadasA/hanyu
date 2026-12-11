import type { Href } from 'expo-router';

type Leaver = {
  canGoBack(): boolean;
  back(): void;
  dismissTo(href: Href, options?: { withAnchor?: boolean }): void;
  replace(href: Href, options?: { withAnchor?: boolean }): void;
};

/**
 * «Cerrar» o «Volver» en una actividad a pantalla completa: se vuelve a donde se
 * estaba, con su pestaña, sus filtros y su punto de desplazamiento. Sin historial
 * (un enlace directo, un aviso), se va a la sección de la actividad, con el índice
 * de su pila debajo.
 */
export function closeActivity(router: Leaver, fallback: Href): void {
  if (router.canGoBack()) router.back();
  else router.replace(fallback, { withAnchor: true });
}

/**
 * Abre una pantalla de las pestañas desde una actividad a pantalla completa. Con
 * push o replace, la actividad quedaba debajo o se cambiaba por otra copia de las
 * pestañas, con la de debajo aún montada; dismissTo cierra la actividad y abre la
 * pestaña, con sus parámetros, en las pestañas que ya había.
 */
export function openTabFromActivity(router: Leaver, href: Href, options?: { withAnchor?: boolean }): void {
  if (router.canGoBack()) router.dismissTo(href, options);
  else router.replace(href, options);
}

/** «Volver a Hoy» lleva siempre a Hoy, se entrara desde donde se entrara. */
export function goToToday(router: Leaver): void {
  openTabFromActivity(router, '/today');
}
