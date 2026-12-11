import { useState } from 'react';
import { Pressable, Text, TextInput } from 'react-native';
import { Stack, Tabs, useRouter } from 'expo-router';
import { act, fireEvent, renderRouter, screen, testRouter } from 'expo-router/testing-library';
import * as PracticeLayout from '../../app/(app)/practice/_layout';
import * as LegalRoute from '../../app/legal/[doc]';
import { RootStack } from './RootStack';

// UX-03 y UX-10. La raíz era un Slot, sin historial: al cerrar una actividad a
// pantalla completa (ejercicios, lector, simulacro) las pestañas se montaban de
// nuevo y se caía en Hoy, aunque se hubiera entrado desde Práctica. Y la pantalla
// legal volvía con replace('/sign-up'): el registro se montaba otra vez, vacío.
function ExercisesCover() {
  const router = useRouter();
  return (
    <>
      <Text>Portada de ejercicios</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push('/exercises')}>
        <Text>Empezar</Text>
      </Pressable>
    </>
  );
}

function SignUp() {
  const [email, setEmail] = useState('');
  const router = useRouter();
  return (
    <>
      <TextInput accessibilityLabel="Correo" value={email} onChangeText={setEmail} />
      <Pressable accessibilityRole="button" onPress={() => router.push('/legal/privacidad?from=sign-up')}>
        <Text>Política de privacidad</Text>
      </Pressable>
    </>
  );
}

const routes = {
  _layout: RootStack,
  '(app)/_layout': () => <Tabs />,
  '(app)/today': () => <Text>Hoy</Text>,
  '(app)/practice/_layout': PracticeLayout,
  '(app)/practice/index': () => <Text>Índice de Práctica</Text>,
  '(app)/practice/exercises': ExercisesCover,
  '(auth)/_layout': () => <Stack screenOptions={{ headerShown: false }} />,
  '(auth)/sign-up': SignUp,
  'legal/[doc]': LegalRoute,
  exercises: () => <Text>Sesión de ejercicios</Text>,
};

describe('raíz de la app', () => {
  it('al cerrar una actividad abierta desde Práctica se vuelve a Práctica, no a Hoy', async () => {
    await renderRouter(routes, { initialUrl: '/practice/exercises' });
    await fireEvent.press(screen.getByRole('button', { name: 'Empezar' }));
    expect(screen.getByText('Sesión de ejercicios')).toBeTruthy();

    await act(async () => {
      testRouter.back();
    });

    expect(screen.getByText('Portada de ejercicios')).toBeTruthy();
    expect(screen.queryByText('Hoy')).toBeNull();
  });

  it('leer la política desde el registro y volver conserva lo escrito', async () => {
    await renderRouter(routes, { initialUrl: '/sign-up' });
    await fireEvent.changeText(screen.getByLabelText('Correo'), 'ana@example.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Política de privacidad' }));

    await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));

    expect(screen.getByLabelText('Correo').props.value).toBe('ana@example.com');
  });
});
