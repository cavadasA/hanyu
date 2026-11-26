import { Text } from 'react-native';
import { Tabs } from 'expo-router';
import { act, renderRouter, screen, testRouter } from 'expo-router/testing-library';
import * as OldProgressRoute from '../../app/(app)/progress';
import * as YouLayout from '../../app/(app)/you/_layout';

// P3: Progreso era una pestaña oculta, sin botón de volver. Ahora vive en la
// pila de Tú, y /progress (deep links antiguos) redirige allí.
describe('ruta de Progreso', () => {
  const routes = {
    '(app)/_layout': () => <Tabs />,
    '(app)/today': () => <Text>Hoy</Text>,
    '(app)/progress': OldProgressRoute,
    '(app)/you/_layout': YouLayout,
    '(app)/you/index': () => <Text>Pantalla Tú</Text>,
    '(app)/you/progress': () => <Text>Pantalla Progreso</Text>,
  };

  it('/progress abre Progreso, y volver lleva a Tú', async () => {
    await renderRouter(routes, { initialUrl: '/progress' });
    expect(screen.getByText('Pantalla Progreso')).toBeTruthy();

    await act(async () => {
      testRouter.back();
    });
    expect(screen.getByText('Pantalla Tú')).toBeTruthy();
  });
});
