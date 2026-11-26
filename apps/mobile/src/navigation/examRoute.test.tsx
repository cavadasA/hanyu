import { Text } from 'react-native';
import { Tabs } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import * as PracticeLayout from '../../app/(app)/practice/_layout';
import * as OldExamRoute from '../../app/(app)/practice/exam/[form]';

// P4: durante el simulacro, la barra de pestañas dejaba salir con un toque a
// mitad del 听力. El simulacro vive ahora fuera de las pestañas, en /exam/[form],
// y la ruta antigua redirige para no romper enlaces.
describe('ruta del simulacro', () => {
  const routes = {
    '(app)/_layout': () => <Tabs />,
    '(app)/today': () => <Text>Hoy</Text>,
    '(app)/practice/_layout': PracticeLayout,
    '(app)/practice/index': () => <Text>Índice de Práctica</Text>,
    '(app)/practice/expression': () => <Text>Expresión</Text>,
    '(app)/practice/exam/[form]': OldExamRoute,
    'exam/[form]': () => <Text>Pantalla del simulacro</Text>,
  };

  it('el enlace antiguo /practice/exam/next abre el simulacro, sin pestañas', async () => {
    await renderRouter(routes, { initialUrl: '/practice/exam/next' });

    expect(screen.getByText('Pantalla del simulacro')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /today/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /practice/i })).toBeNull();
  });
});
