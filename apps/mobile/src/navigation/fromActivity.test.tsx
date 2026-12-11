import { Pressable, Text } from 'react-native';
import { Tabs, useLocalSearchParams, useRouter } from 'expo-router';
import { act, fireEvent, renderRouter, screen, testRouter } from 'expo-router/testing-library';
import type { PlanStep } from '@hanyu/data';
import { RootStack } from './RootStack';
import { openPlanStep } from '../today/planSteps';
import { ReminderTapHandler } from '../reminders/ReminderTapHandler';

// Con la raíz en pila, un push desde una actividad a pantalla completa hacia una
// pestaña («Seguir con: Repasos» al acabar los ejercicios, o tocar un aviso)
// apilaba otra copia de las pestañas encima: dos barras, dos Hoy, y volver atrás
// llevaba a la sesión ya terminada.
let mockTap: ((response: unknown) => void) | null = null;
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  addNotificationResponseReceivedListener: (listener: (response: unknown) => void) => {
    mockTap = listener;
    return { remove: jest.fn() };
  },
}));
jest.mock('../reminders/reminders', () => ({ refreshReminders: jest.fn() }));

function Cards() {
  const params = useLocalSearchParams();
  return <Text>{`Repasos ${params.mode ?? ''}`}</Text>;
}

function Session() {
  const router = useRouter();
  const go = (step: PlanStep) => () => openPlanStep(step, router, 1, { fromActivity: true });
  return (
    <>
      <Text>Sesión</Text>
      <Pressable accessibilityRole="button" onPress={go({ kind: 'new_items', status: 'ready', payload: {} } as PlanStep)}>
        <Text>Seguir con palabras</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={go({ kind: 'reading', status: 'ready', payload: { id: 'casa' } } as PlanStep)}>
        <Text>Seguir con lectura</Text>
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
  _layout: () => (
    <>
      <ReminderTapHandler />
      <RootStack />
    </>
  ),
  '(app)/_layout': () => <Tabs />,
  '(app)/today': Today,
  '(app)/cards': Cards,
  exercises: Session,
  'reading/[id]': () => <Text>Lector</Text>,
};

async function openSession() {
  await renderRouter(routes, { initialUrl: '/today' });
  await fireEvent.press(screen.getByRole('button', { name: 'Hoy' }));
  expect(screen.getByText('Sesión')).toBeTruthy();
}

const mounted = (text: RegExp) => screen.queryAllByText(text, { includeHiddenElements: true }).length;

describe('desde una actividad a pantalla completa', () => {
  it('«Seguir con» un paso de las pestañas cierra la actividad y no duplica las pestañas', async () => {
    await openSession();
    await fireEvent.press(screen.getByRole('button', { name: 'Seguir con palabras' }));

    expect(screen.getByText('Repasos learn')).toBeTruthy();
    expect(mounted(/^Sesión$/)).toBe(0);
    expect(mounted(/^Hoy$/)).toBe(1);
  });

  it('«Seguir con» la lectura cambia la actividad por el lector: volver lleva a Hoy', async () => {
    await openSession();
    await fireEvent.press(screen.getByRole('button', { name: 'Seguir con lectura' }));
    expect(screen.getByText('Lector')).toBeTruthy();

    await act(async () => {
      testRouter.back();
    });
    expect(mounted(/^Sesión$/)).toBe(0);
    expect(screen.getByText('Hoy')).toBeTruthy();
  });

  it('tocar un aviso durante una actividad lleva a Hoy sin duplicar las pestañas', async () => {
    await openSession();
    await act(async () => {
      mockTap?.({ notification: { request: { content: { data: { url: '/today' } } } } });
    });

    expect(mounted(/^Sesión$/)).toBe(0);
    expect(mounted(/^Hoy$/)).toBe(1);
  });
});
