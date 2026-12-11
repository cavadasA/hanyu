/**
 * Pestañas cuya pila vuelve a la portada al salir de ellas. Sus subpantallas son de
 * consulta o de ajustes (Plan de estudio, Ajustes, Progreso; Ajustes de repaso,
 * Tarjetas pausadas): si se quedaban abiertas, lo que se abría después desde Hoy se
 * apilaba encima y volver llevaba a ellas en vez de a la portada. La portada no se
 * desmonta: una sesión de Repasos a medias sigue ahí.
 */
const RESET_ON_LEAVE: readonly string[] = ['you', 'cards'];

export function tabStackOptions(name: string): { popToTopOnBlur?: boolean } {
  return RESET_ON_LEAVE.includes(name) ? { popToTopOnBlur: true } : {};
}
