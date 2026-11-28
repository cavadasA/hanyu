import { useEffect, useState } from 'react';
import { getData } from './data';

/**
 * Para qué estudia el usuario (Plan 15): 'learn' o 'exam'. null mientras carga o si
 * no se pudo leer; quien lo usa decide qué hacer sin saberlo (normalmente, lo de siempre).
 */
export function useStudyGoal(): 'learn' | 'exam' | null {
  const [goal, setGoal] = useState<'learn' | 'exam' | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => getData().settings.getSettings())
      .then((settings) => {
        const value = (settings as { goal?: string } | null)?.goal;
        if (!cancelled && (value === 'learn' || value === 'exam')) setGoal(value);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  return goal;
}
