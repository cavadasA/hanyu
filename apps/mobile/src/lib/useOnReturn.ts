import { useCallback, useRef } from 'react';
import { useFocusEffect } from 'expo-router';

/**
 * Llama a `callback` cada vez que se vuelve a la pantalla, no la primera vez que
 * se enfoca (la propia pantalla ya carga al montarse). Con la raíz en pila, una
 * lista sigue montada debajo de la actividad que se abrió desde ella.
 */
export function useOnReturn(callback: () => void): void {
  const latest = useRef(callback);
  latest.current = callback;
  const focusedBefore = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (focusedBefore.current) latest.current();
      focusedBefore.current = true;
    }, []),
  );
}
