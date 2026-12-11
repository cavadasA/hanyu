import { Pressable, Text } from 'react-native';
import { Tabs } from 'expo-router';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as PracticeLayout from '../../app/(app)/practice/_layout';
import * as LibraryLayout from '../../app/(app)/library/_layout';
import * as GrammarLayout from '../../app/(app)/library/grammar/_layout';
import { BackLink } from './BackLink';
import { openInTab } from './openInTab';

// UX-06. Las subpantallas de Práctica y Biblioteca no tenían cabecera ni flecha:
// sólo se subía al índice con el gesto o tocando otra vez la pestaña.
function Today() {
  return (
    <Pressable accessibilityRole="button" onPress={() => openInTab('/library/grammar/7')}>
      <Text>Hoy</Text>
    </Pressable>
  );
}

const routes = {
  '(app)/_layout': () => <Tabs />,
  '(app)/today': Today,
  '(app)/practice/_layout': PracticeLayout,
  '(app)/practice/index': () => <Text>Índice de Práctica</Text>,
  '(app)/practice/exercises': () => <BackLink label="Práctica" href="/practice" />,
  '(app)/library/_layout': LibraryLayout,
  '(app)/library/index': () => <Text>Índice de Biblioteca</Text>,
  '(app)/library/grammar/_layout': GrammarLayout,
  '(app)/library/grammar/index': () => (
    <>
      <Text>Lista de gramática</Text>
      <BackLink label="Biblioteca" href="/library" />
    </>
  ),
  '(app)/library/grammar/[id]': () => <BackLink label="Gramática" href="/library/grammar" />,
};

describe('BackLink', () => {
  it('se anuncia como botón con su destino', async () => {
    await renderRouter(routes, { initialUrl: '/practice/exercises' });
    expect(screen.getByRole('button', { name: 'Volver a Práctica' })).toBeTruthy();
  });

  it('sube al índice de su sección', async () => {
    await renderRouter(routes, { initialUrl: '/practice/exercises' });
    await fireEvent.press(screen.getByRole('button', { name: 'Volver a Práctica' }));
    expect(screen.getByText('Índice de Práctica')).toBeTruthy();
  });

  it('abierta desde Hoy, sube por la sección y no vuelve a Hoy', async () => {
    await renderRouter(routes, { initialUrl: '/today' });
    await fireEvent.press(screen.getByRole('button', { name: 'Hoy' }));

    await fireEvent.press(screen.getByRole('button', { name: 'Volver a Gramática' }));
    expect(screen.getByText('Lista de gramática')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Volver a Biblioteca' }));
    expect(screen.getByText('Índice de Biblioteca')).toBeTruthy();
  });
});
