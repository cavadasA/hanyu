import { Pressable, Text } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { act, fireEvent, renderRouter, screen, testRouter } from 'expo-router/testing-library';
import * as PracticeLayout from '../../app/(app)/practice/_layout';
import { RootStack } from './RootStack';
import { closeActivity, goToToday } from './leaveActivity';

// Las actividades a pantalla completa viven encima de las pestañas. Salir de una
// tiene dos formas: «Cerrar» vuelve a donde se estaba y «Volver a Hoy» lleva a Hoy,
// se entrara desde donde se entrara. Sin historial (un enlace directo o un aviso),
// las dos tienen un destino útil.
function Session() {
  const router = useRouter();
  return (
    <>
      <Text>Sesión</Text>
      <Pressable accessibilityRole="button" onPress={() => closeActivity(router, '/practice/exercises')}>
        <Text>Cerrar</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => goToToday(router)}>
        <Text>Volver a Hoy</Text>
      </Pressable>
    </>
  );
}

function Cover() {
  const router = useRouter();
  return (
    <>
      <Text>Portada</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push('/exercises')}>
        <Text>Empezar</Text>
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
  '(app)/practice/exercises': Cover,
  exercises: Session,
};

describe('salir de una actividad', () => {
  it('«Volver a Hoy» lleva a Hoy aunque se entrara desde Práctica, sin dejar la sesión debajo', async () => {
    await renderRouter(routes, { initialUrl: '/practice/exercises' });
    await fireEvent.press(screen.getByRole('button', { name: 'Empezar' }));

    await fireEvent.press(screen.getByRole('button', { name: 'Volver a Hoy' }));

    expect(screen.getByText('Hoy')).toBeTruthy();
    expect(screen.queryByText('Sesión')).toBeNull();
    expect(testRouter.canGoBack()).toBe(false);
  });

  it('«Volver a Hoy» desde un enlace directo también lleva a Hoy', async () => {
    await renderRouter(routes, { initialUrl: '/exercises' });

    await fireEvent.press(screen.getByRole('button', { name: 'Volver a Hoy' }));

    expect(screen.getByText('Hoy')).toBeTruthy();
    expect(screen.queryByText('Sesión')).toBeNull();
  });

  it('«Cerrar» desde un enlace directo lleva a la sección de la actividad', async () => {
    await renderRouter(routes, { initialUrl: '/exercises' });

    await fireEvent.press(screen.getByRole('button', { name: 'Cerrar' }));

    expect(screen.getByText('Portada')).toBeTruthy();
    await act(async () => {
      testRouter.back();
    });
    expect(screen.getByText('Índice de Práctica')).toBeTruthy();
  });
});
