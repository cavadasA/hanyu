/**
 * Título de gramática, unidad o lectura para lectores de pantalla: el chino
 * y, si lo hay, el español (P5 de la auditoría UX). En pantalla el español va
 * en su propia línea, debajo del chino.
 */
export function bilingualLabel(zh: string, es: string | null | undefined): string {
  const spanish = es?.trim();
  return spanish ? `${zh} · ${spanish}` : zh;
}
