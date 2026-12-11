import { Stack } from 'expo-router';

// Repasos y, encima, sus ajustes y las tarjetas en pausa. El índice queda siempre
// debajo, aunque se entre directo a una subpantalla (un enlace o la pila restaurada).
export const unstable_settings = { initialRouteName: 'index' };

export default function CardsLayout() {
  return (
    <Stack initialRouteName="index" screenOptions={{ headerShown: false }}>
      <Stack.Screen name="settings" options={{ headerShown: true, title: 'Ajustes de repaso', headerBackTitle: 'Repasos' }} />
      <Stack.Screen name="paused" options={{ headerShown: true, title: 'Tarjetas pausadas', headerBackTitle: 'Repasos' }} />
    </Stack>
  );
}
