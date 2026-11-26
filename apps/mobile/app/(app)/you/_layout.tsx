import { Stack } from 'expo-router';

// P3: Progreso vive dentro de Tú. Con el índice siempre debajo, volver (con la
// cabecera o el gesto) lleva a Tú aunque se entre desde Hoy o por un deep link.
export const unstable_settings = { initialRouteName: 'index' };

export default function YouLayout() {
  return (
    <Stack initialRouteName="index" screenOptions={{ headerShown: false }}>
      <Stack.Screen name="progress" options={{ headerShown: true, title: 'Progreso', headerBackTitle: 'Tú' }} />
    </Stack>
  );
}
