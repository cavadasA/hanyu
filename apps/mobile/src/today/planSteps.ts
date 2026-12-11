import type { useRouter } from 'expo-router';
import type { PlanStep } from '@hanyu/data';
import { openInTab } from '../navigation/openInTab';
import { startStudyHref } from '../lib/useRequestedStudyMode';

type Router = ReturnType<typeof useRouter>;

export const STEP_LABELS: Record<PlanStep['kind'], string> = {
  reviews: 'Repasos',
  relearning: 'Reaprendizaje',
  new_items: 'Palabras nuevas',
  reading: 'Lectura',
  exercises: 'Ejercicios',
  exam: 'Simulacro HSK',
};

/**
 * Lo hecho y la meta de hoy de un paso del plan, o null si el paso no los da.
 * En repasos, target es el límite diario (200): «Repasadas 3 de 200» dejaba la
 * barra casi vacía con 14 pendientes. Lo de hoy es lo hecho más lo pendiente,
 * sin pasar del límite.
 */
export function planStepProgress(step: PlanStep): { completed: number; target: number } | null {
  const payload = step.payload ?? {};
  const count = typeof payload.count === 'number' ? payload.count : null;
  const completed = typeof payload.completed === 'number' ? payload.completed : null;
  const dailyLimit = typeof payload.target === 'number' ? payload.target : null;
  const target = step.kind === 'reviews' && dailyLimit !== null && completed !== null && count !== null
    ? Math.min(dailyLimit, completed + count)
    : dailyLimit;
  const unitProgress = typeof payload.unit_progress === 'string' ? payload.unit_progress : undefined;
  const unitMatch = unitProgress?.match(/^(\d+)\/(\d+)$/);
  const progressCompleted = completed ?? (unitMatch ? Number(unitMatch[1]) : null);
  const progressTarget = target ?? (unitMatch ? Number(unitMatch[2]) : null);
  return progressCompleted !== null && progressTarget !== null
    ? { completed: progressCompleted, target: progressTarget }
    : null;
}

export function isPlanStepDone(step: PlanStep): boolean {
  const progress = planStepProgress(step);
  return progress !== null && progress.target > 0 && progress.completed >= progress.target;
}

/**
 * Lo siguiente que toca hoy, saltándose `except`. El simulacro es opcional y
 * dura casi una hora: nunca es «lo siguiente».
 */
export function nextPendingStep(steps: PlanStep[], except: PlanStep['kind'][] = []): PlanStep | null {
  return steps.find((step) =>
    step.status === 'ready' && step.kind !== 'exam' && !except.includes(step.kind) && !isPlanStepDone(step),
  ) ?? null;
}

/** «Empezar lectura» abre la lectura del plan (H22), con pinyin si es con ayuda (P7). */
export function openReading(router: Router, slug: string | undefined, assisted = false): void {
  if (!slug) {
    openInTab('/practice/readings', router);
    return;
  }
  // El lector va a pantalla completa, fuera de las pestañas.
  router.push({
    pathname: '/reading/[id]',
    params: assisted ? { id: slug, pinyin: '1' } : { id: slug },
  });
}

/** Abre la pantalla de un paso del plan de Hoy. */
export function openPlanStep(step: PlanStep, router: Router, currentLevel: number | null | undefined): void {
  const payload = step.payload ?? {};
  if (step.kind === 'new_items' && typeof payload.grammar_id === 'number') {
    openInTab({
      pathname: '/library/grammar/[id]',
      params: {
        id: String(payload.grammar_id),
        level: String(typeof payload.unit_level === 'number' ? payload.unit_level : currentLevel ?? 1),
      },
    }, router);
  } else if (step.kind === 'exercises') {
    // La sesión va a pantalla completa y empieza sin portada.
    router.push('/exercises');
  } else if (step.kind === 'exam') {
    // El simulacro vive fuera de las pestañas (P4): ruta raíz /exam.
    router.push('/exam/next');
  } else if (step.kind === 'reading') {
    openReading(router, typeof payload.id === 'string' ? payload.id : undefined, payload.assisted === true);
  } else {
    // Repasos empieza la sesión del paso en un toque: «Empezar a aprender» abría
    // antes el selector, con un segundo «Empezar sesión».
    router.push(startStudyHref(step.kind === 'new_items' ? 'learn' : 'review'));
  }
}
