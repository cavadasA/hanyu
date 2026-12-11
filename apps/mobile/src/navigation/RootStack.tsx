import { Stack } from 'expo-router';

/**
 * La raíz es una pila y no un Slot. Con el Slot no había historial: cerrar una
 * actividad a pantalla completa (ejercicios, lector, simulacro, tonos) montaba
 * otra vez las pestañas y se caía en Hoy, sin la pestaña, los filtros ni el punto
 * de desplazamiento de donde se venía. Y volver de la pantalla legal montaba el
 * registro de nuevo, vacío. En una pila, las pestañas siguen montadas debajo.
 *
 * Los grupos entran sin animación: pasar del acceso a la app (o al revés) es un
 * cambio de sitio, no una pantalla que se apila.
 */
export function RootStack() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" options={{ animation: 'none' }} />
      <Stack.Screen name="(app)" options={{ animation: 'none' }} />
      <Stack.Screen name="(auth)" options={{ animation: 'none' }} />
      <Stack.Screen name="onboarding" options={{ animation: 'none' }} />
      {/* Un trazo a mitad del simulacro no debe sacar de él (como en su ruta antigua). */}
      <Stack.Screen name="exam/[form]" options={{ gestureEnabled: false }} />
    </Stack>
  );
}
