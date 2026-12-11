import type { Href } from 'expo-router';

type Leaver = {
  canGoBack(): boolean;
  back(): void;
  dismissTo(href: Href): void;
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
 * «Volver a Hoy» lleva siempre a Hoy. Con un replace, la actividad se cambiaba por
 * otra copia de las pestañas y la de debajo seguía montada; dismissTo desapila
 * hasta las pestañas que ya había y elige Hoy en ellas.
 */
export function goToToday(router: Leaver): void {
  if (router.canGoBack()) router.dismissTo('/today');
  else router.replace('/today');
}
