import { Stack } from 'expo-router';

// P3: Progreso (y el plan y los ajustes) viven dentro de Tú. Con el índice siempre debajo, volver (con la
// cabecera o el gesto) lleva a Tú aunque se entre desde Hoy o por un deep link.
export const unstable_settings = { initialRouteName: 'index' };

export default function YouLayout() {
  return (
    <Stack initialRouteName="index" screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" options={{ title: 'Tú' }} />
      <Stack.Screen name="progress" options={{ headerShown: true, title: 'Progreso', headerBackTitle: 'Tú' }} />
      {/* Sin headerBackTitle: la flecha dice de dónde se viene (a Ajustes se llega
          desde Tú y desde el recordatorio del plan). El índice se llama «Tú». */}
      <Stack.Screen name="plan" options={{ headerShown: true, title: 'Plan de estudio' }} />
      <Stack.Screen name="settings" options={{ headerShown: true, title: 'Ajustes' }} />
    </Stack>
  );
}
