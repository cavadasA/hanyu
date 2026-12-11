import { useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';

/**
 * Mientras `when` sea cierto, cualquier salida de la pantalla (la ✕, el gesto de
 * iOS, Atrás de Android, un replace) se detiene y llama a `ask` con la salida
 * pendiente. Quien pregunta llama a `leave` si la persona confirma.
 */
export function useConfirmLeave(when: boolean, ask: (leave: () => void) => void): void {
  const navigation = useNavigation();
  usePreventRemove(when, ({ data }) => {
    ask(() => navigation.dispatch(data.action));
  });
}
