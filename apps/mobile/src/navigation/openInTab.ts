import { router as globalRouter, type Href } from 'expo-router';

type Pusher = { push: (href: Href, options?: { withAnchor?: boolean }) => void };

/**
 * Abre una pantalla que vive en otra pestaña (Hoy → Ejercicios, Ficha de
 * gramática → Lectura…) dejando debajo el índice de esa pestaña.
 *
 * Con un router.push a secas, si la pestaña no se había visitado, su pila
 * quedaba con esa pantalla como única: sin volver atrás, sin gesto y sin que
 * tocar la pestaña llevara al índice. withAnchor apila antes el
 * initialRouteName ('index') de cada pila anidada.
 */
export function openInTab(href: Href, router: Pusher = globalRouter) {
  router.push(href, { withAnchor: true });
}
