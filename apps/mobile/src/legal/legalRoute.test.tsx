import { Text } from 'react-native';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as LegalRoute from '../../app/legal/[doc]';

// La raíz de la app es un Slot, sin historial: «Volver» desde la política
// llevaba siempre a Hoy. Ahora vuelve a la pantalla de la que se vino.
describe('ruta legal', () => {
  const routes = {
    'legal/[doc]': LegalRoute,
    you: () => <Text>Pantalla Tú</Text>,
    'sign-up': () => <Text>Pantalla de registro</Text>,
    index: () => <Text>Inicio</Text>,
  };

  it.each([
    ['you', 'Pantalla Tú'],
    ['sign-up', 'Pantalla de registro'],
  ])('desde %s, «Volver» regresa allí', async (from, expected) => {
    await renderRouter(routes, { initialUrl: `/legal/terminos?from=${from}` });
    expect(screen.getByText('Términos de uso')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByText('Volver'));
    });
    expect(screen.getByText(expected)).toBeTruthy();
  });
});
