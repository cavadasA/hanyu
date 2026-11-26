import { StyleSheet, Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { tokens } from '../theme/tokens';
import { Screen } from './Screen';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));

// P3: Progreso dentro de Tú tiene cabecera nativa («‹ Tú»), que ya respeta la
// zona segura. Screen sumaba además el margen superior y dejaba un hueco.
describe('Screen', () => {
  it('por defecto deja sitio a la zona segura de arriba', async () => {
    await render(<Screen><Text>contenido</Text></Screen>);
    const style = StyleSheet.flatten(screen.getByTestId('screen-scroll').props.contentContainerStyle);
    expect(style.paddingTop).toBe(47 + tokens.spacing.lg);
  });

  it('bajo una cabecera no vuelve a sumarla', async () => {
    await render(<Screen topInset={false}><Text>contenido</Text></Screen>);
    const style = StyleSheet.flatten(screen.getByTestId('screen-scroll').props.contentContainerStyle);
    expect(style.paddingTop).toBe(tokens.spacing.lg);
  });
});
