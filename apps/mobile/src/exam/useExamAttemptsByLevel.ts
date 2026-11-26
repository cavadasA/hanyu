// Los intentos de simulacro de cada nivel que ofrece la app (1–3), para Progreso: la
// tarjeta de preparación y la fila de rendimiento. Un nivel sin intentos queda con [].
import { useEffect, useState } from 'react';
import type { ExamAttempt } from '@hanyu/data';
import { getData } from '../lib/data';
import { OFFERED_LEVELS } from '../onboarding/placement';

export type AttemptsByLevel = Array<{ level: number; attempts: ExamAttempt[] }>;

export function useExamAttemptsByLevel(): { byLevel: AttemptsByLevel | null; failed: boolean } {
  const [byLevel, setByLevel] = useState<AttemptsByLevel | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all(OFFERED_LEVELS.map(async level => ({ level, attempts: await getData().exam.listExamAttempts(level) })))
      .then(result => {
        if (!cancelled) setByLevel(result);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { byLevel, failed };
}
