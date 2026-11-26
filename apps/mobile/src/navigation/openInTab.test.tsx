import { Pressable, Text } from 'react-native';
import { Tabs } from 'expo-router';
import { act, fireEvent, renderRouter, screen, testRouter } from 'expo-router/testing-library';
import * as PracticeLayout from '../../app/(app)/practice/_layout';
import * as LibraryLayout from '../../app/(app)/library/_layout';
import * as ReadingsLayout from '../../app/(app)/practice/readings/_layout';
import * as DecksLayout from '../../app/(app)/library/decks/_layout';
import { openInTab } from './openInTab';

// Hoy abría Ejercicios con router.push('/practice/exercises'). Si la pestaña
// Práctica no se había visitado, su pila quedaba con Ejercicios como única
// pantalla: sin botón de volver, sin gesto y tocar la pestaña no llevaba al
// índice. Lecturas, Errores y Expresión dejaban de ser alcanzables hasta
// terminar los ejercicios o cerrar la app.
function Today() {
  return (
    <>
      <Text>Hoy</Text>
      <Pressable accessibilityRole="button" onPress={() => openInTab('/practice/exercises')}>
        <Text>Ir a ejercicios</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => openInTab('/practice/readings/abc')}>
        <Text>Ir a una lectura</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => openInTab('/library/decks/42')}>
        <Text>Ir a un mazo</Text>
      </Pressable>
    </>
  );
}

const routes = {
  _layout: () => <Tabs />,
  today: Today,
  'practice/_layout': PracticeLayout,
  'practice/index': () => <Text>Índice de Práctica</Text>,
  'practice/exercises': () => <Text>Ejercicios</Text>,
  'practice/expression': () => <Text>Expresión</Text>,
  'practice/exam/[form]': () => <Text>Simulacro</Text>,
  'practice/readings/_layout': ReadingsLayout,
  'practice/readings/index': () => <Text>Lista de lecturas</Text>,
  'practice/readings/[id]': () => <Text>Una lectura</Text>,
  'library/_layout': LibraryLayout,
  'library/index': () => <Text>Índice de Biblioteca</Text>,
  'library/decks/_layout': DecksLayout,
  'library/decks/index': () => <Text>Lista de mazos</Text>,
  'library/decks/[id]': () => <Text>Un mazo</Text>,
};

describe('openInTab', () => {
  it('desde Hoy, Ejercicios queda encima del índice de Práctica', async () => {
    await renderRouter(routes, { initialUrl: '/today' });

    await fireEvent.press(screen.getByRole('button', { name: 'Ir a ejercicios' }));
    expect(screen.getByText('Ejercicios')).toBeTruthy();

    await act(async () => {
      testRouter.back();
    });
    expect(screen.getByText('Índice de Práctica')).toBeTruthy();
  });

  it('una lectura abierta desde otra pestaña vuelve a la lista de lecturas', async () => {
    await renderRouter(routes, { initialUrl: '/today' });

    await fireEvent.press(screen.getByRole('button', { name: 'Ir a una lectura' }));
    expect(screen.getByText('Una lectura')).toBeTruthy();

    await act(async () => {
      testRouter.back();
    });
    expect(screen.getByText('Lista de lecturas')).toBeTruthy();
  });

  it('un mazo abierto desde otra pestaña vuelve a la lista de mazos', async () => {
    await renderRouter(routes, { initialUrl: '/today' });

    await fireEvent.press(screen.getByRole('button', { name: 'Ir a un mazo' }));
    expect(screen.getByText('Un mazo')).toBeTruthy();

    await act(async () => {
      testRouter.back();
    });
    expect(screen.getByText('Lista de mazos')).toBeTruthy();
  });
});
