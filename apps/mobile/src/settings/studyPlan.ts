const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

/** «19 de diciembre de 2026». */
export function longDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return match ? `${Number(match[3])} de ${MONTHS[Number(match[2]) - 1]} de ${match[1]}` : value;
}

/** Qué pasa con los mazos al cambiar de nivel a mano (Plan 16). */
export function levelChangeMessage(from: number, to: number): string {
  if (to > from) {
    return `Las palabras nuevas, la gramática y las lecturas saldrán de HSK ${to}. `
      + `Si no tienes el mazo de HSK ${to}, se añade; tus otros mazos siguen activos y sus repasos continúan.`;
  }
  return `Las palabras nuevas, la gramática y las lecturas volverán a salir de HSK ${to}. `
    + 'No se borra nada: tus mazos siguen activos y sus repasos continúan. '
    + `Si ya tienes asentado lo que pide HSK ${to}, Hoy te volverá a subir.`;
}

export const GOAL_LABELS = { learn: 'Aprender a mi ritmo', exam: 'Aprobar un examen' } as const;

/** La segunda línea del plan: «Preparas el HSK 3 · Sin fecha» o «Aprender a mi ritmo». */
export function goalSummary(settings: {
  goal?: string | null;
  exam_level?: number | null;
  exam_date?: string | null;
  current_level: number;
}): string {
  if (settings.goal !== 'exam') return GOAL_LABELS.learn;
  const date = settings.exam_date ? longDate(settings.exam_date) : 'Sin fecha';
  return `Preparas el HSK ${settings.exam_level ?? settings.current_level} · ${date}`;
}
