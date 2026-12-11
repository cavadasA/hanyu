import { Pressable, Text } from 'react-native';
import { router, Tabs, useLocalSearchParams, useRouter } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { openInTab } from './openInTab';
import { tabStackOptions } from './tabStacks';
import YouLayout from '../../app/(app)/you/_layout';
import CardsLayout from '../../app/(app)/cards/_layout';

// Tú y Repasos tienen su propia pila. Al dejar una pestaña con una subpantalla abierta
// (Ajustes, Ajustes de repaso), lo que se abría después desde Hoy se apilaba encima:
// el plan quedaba sobre Ajustes y volver llevaba a Ajustes en vez de a Tú.

function Today() {
  const router = useRouter();
  return (
    <>
      <Text>Hoy</Text>
      <Pressable accessibilityRole="button" onPress={() => openInTab('/you/plan', router)}>
        <Text>Abrir el plan</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => openInTab({ pathname: '/cards', params: { mode: 'learn' } }, router)}
      >
        <Text>Empezar a aprender</Text>
      </Pressable>
    </>
  );
}

function YouIndex() {
  const router = useRouter();
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push('/you/settings')}>
      <Text>Portada de Tú</Text>
    </Pressable>
  );
}

function CardsIndex() {
  const router = useRouter();
  const params = useLocalSearchParams();
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push('/cards/settings')}>
      <Text>{`Repasos ${params.mode ?? ''}`.trim()}</Text>
    </Pressable>
  );
}

const routes = {
  '(app)/_layout': () => <Tabs screenOptions={({ route }) => tabStackOptions(route.name)} />,
  '(app)/today': Today,
  '(app)/you/_layout': YouLayout,
  '(app)/you/index': YouIndex,
  '(app)/you/plan': () => <Text>Plan de estudio</Text>,
  '(app)/you/settings': () => <Text>Ajustes</Text>,
  '(app)/cards/_layout': CardsLayout,
  '(app)/cards/index': CardsIndex,
  '(app)/cards/settings': () => <Text>Ajustes de repaso</Text>,
};

const mounted = (text: RegExp) => screen.queryAllByText(text, { includeHiddenElements: true }).length;

async function leaveFor(href: '/today') {
  await act(async () => {
    router.navigate(href);
  });
  // La pestaña que se deja vuelve a su portada al acabar la transición.
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
}

describe('las pilas de Tú y Repasos', () => {
  it('el plan abierto desde Hoy queda sobre la portada de Tú, aunque Ajustes se quedara abierto', async () => {
    await renderRouter(routes, { initialUrl: '/you' });
    await fireEvent.press(screen.getByText('Portada de Tú'));
    expect(screen.getByText('Ajustes')).toBeTruthy();

    await leaveFor('/today');
    await fireEvent.press(screen.getByText('Abrir el plan'));
    expect(screen.getByText('Plan de estudio')).toBeTruthy();
    expect(mounted(/^Ajustes$/)).toBe(0);

    await act(async () => {
      router.back();
    });
    expect(screen.getByText('Portada de Tú')).toBeTruthy();
  });

  it('empezar desde Hoy abre Repasos una sola vez, aunque sus ajustes se quedaran abiertos', async () => {
    await renderRouter(routes, { initialUrl: '/cards' });
    await fireEvent.press(screen.getByText('Repasos'));
    expect(screen.getByText('Ajustes de repaso')).toBeTruthy();

    await leaveFor('/today');
    await fireEvent.press(screen.getByText('Empezar a aprender'));
    expect(screen.getByText('Repasos learn')).toBeTruthy();
    expect(mounted(/^Ajustes de repaso$/)).toBe(0);
    expect(mounted(/^Repasos/)).toBe(1);
  });

  it('empezar desde Hoy con Repasos en su portada no apila otra portada', async () => {
    await renderRouter(routes, { initialUrl: '/cards' });
    await leaveFor('/today');
    await fireEvent.press(screen.getByText('Empezar a aprender'));
    expect(screen.getByText('Repasos learn')).toBeTruthy();
    expect(mounted(/^Repasos/)).toBe(1);
  });
});
