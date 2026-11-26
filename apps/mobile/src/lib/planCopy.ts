import type { PlanStep, PlanStepReason, RankReason } from '@hanyu/domain';

export function reasonToText(reason: RankReason): string {
  switch (reason.kind) {
    case 'reinforces_targets':
      return `Refuerza ${reason.count} ${reason.count === 1 ? 'palabra' : 'palabras'} que estás aprendiendo`;
    case 'comprehensible':
      return `Reconocerás alrededor del ${Math.round((reason.ratio ?? 0) * 100)} % de las palabras`;
    case 'too_easy':
      return `Tiene poco vocabulario nuevo (${Math.round((reason.ratio ?? 0) * 100)} % conocidas)`;
    case 'too_many_unknown':
      return `Tiene demasiadas palabras nuevas (${Math.round((reason.ratio ?? 0) * 100)} % conocidas)`;
    case 'new_topic':
      return 'Cubre un tema del examen que aún no has tocado';
    case 'seen_recently':
      return 'La has visto hace poco';
    case 'with_help':
      return `Con el pinyin activado para ayudarte: conoces el ${Math.round((reason.ratio ?? 0) * 100)} % de las palabras`;
  }
}

export function unavailableToText(
  reason: PlanStepReason | undefined,
  kind: PlanStep['kind'],
): string {
  switch (reason) {
    case 'nothing_due':
      return 'Nada pendiente por ahora';
    case 'no_content':
      return kind === 'reading'
        ? 'Todavía no hay lecturas disponibles'
        : 'Todavía no hay ejercicios disponibles';
    case 'no_suitable_content':
      return kind === 'reading'
        ? 'Ya has leído todas las lecturas de tu nivel'
        : 'Hay ejercicios, pero ninguno encaja con tu nivel ahora';
    case 'content_unavailable':
      return kind === 'reading'
        ? 'No se ha podido preparar el catálogo de lecturas ahora mismo'
        : 'No se ha podido preparar el catálogo de ejercicios ahora mismo';
    case 'no_exam_date':
      return 'Añade una fecha de examen en tu perfil para activar este formato';
    case 'daily_limit_reached':
      return 'Ya has introducido las palabras nuevas de hoy';
    case 'no_deck':
      return 'Añade un mazo en Biblioteca → Mazos para empezar';
    case 'no_new_words':
      return 'No quedan palabras nuevas en tus mazos activos';
    case 'unit_unavailable':
      return 'No hay una unidad disponible para introducir palabras nuevas ahora';
    default:
      return '';
  }
}
