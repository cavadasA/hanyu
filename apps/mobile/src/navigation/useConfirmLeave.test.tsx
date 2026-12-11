import { useState } from 'react';
import { Alert, Pressable, Text } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { act, fireEvent, renderRouter, screen, testRouter } from 'expo-router/testing-library';
import { RootStack } from './RootStack';
import { useConfirmLeave } from './useConfirmLeave';

// UX-07. La ✕ de los ejercicios salía sin avisar y se perdía la ronda; el gesto
// y Atrás de Android, igual. Con algo que perder, cualquier salida pregunta; sin
// nada empezado, se sale al momento.
function Session() {
  const router = useRouter();
  const [answered, setAnswered] = useState(0);
  useConfirmLeave(answered > 0, (leave) =>
    Alert.alert('¿Salir?', 'Se perderá la ronda.', [
      { text: 'Seguir', style: 'cancel' },
      { text: 'Salir', style: 'destructive', onPress: leave },
    ]),
  );
  return (
    <>
      <Text>Sesión</Text>
      <Pressable accessibilityRole="button" onPress={() => setAnswered(answered + 1)}>
        <Text>Responder</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.back()}>
        <Text>Cerrar</Text>
      </Pressable>
    </>
  );
}

function Today() {
  const router = useRouter();
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push('/exercises')}>
      <Text>Hoy</Text>
    </Pressable>
  );
}

const routes = {
  _layout: RootStack,
  '(app)/_layout': () => <Tabs />,
  '(app)/today': Today,
  exercises: Session,
};

async function openSession() {
  await renderRouter(routes, { initialUrl: '/today' });
  await fireEvent.press(screen.getByRole('button', { name: 'Hoy' }));
  expect(screen.getByText('Sesión')).toBeTruthy();
}

describe('useConfirmLeave', () => {
  let alert: jest.SpyInstance;
  beforeEach(() => {
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });
  afterEach(() => alert.mockRestore());

  it('sin nada empezado, se sale sin preguntar', async () => {
    await openSession();
    await fireEvent.press(screen.getByRole('button', { name: 'Cerrar' }));

    expect(alert).not.toHaveBeenCalled();
    expect(screen.queryByText('Sesión')).toBeNull();
  });

  it('con algo que perder, el botón pregunta y no sale hasta confirmar', async () => {
    await openSession();
    await fireEvent.press(screen.getByRole('button', { name: 'Responder' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Cerrar' }));

    expect(alert).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Sesión')).toBeTruthy();

    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    await act(async () => {
      buttons.find((button) => button.text === 'Salir')?.onPress?.();
    });
    expect(screen.queryByText('Sesión')).toBeNull();
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('Atrás del sistema pregunta igual que el botón', async () => {
    await openSession();
    await fireEvent.press(screen.getByRole('button', { name: 'Responder' }));
    await act(async () => {
      testRouter.back();
    });

    expect(alert).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Sesión')).toBeTruthy();
  });
});
