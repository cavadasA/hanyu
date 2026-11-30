import { fireEvent, render, screen } from '@testing-library/react-native';
import { GrammarNote } from './GrammarNote';

describe('GrammarNote', () => {
  it('va plegada: dice cuántos puntos hay y los enseña al tocarla', async () => {
    await render(<GrammarNote points={[{ code: '6.3.4', title: '比较句', category: '句子' }]} />);

    expect(screen.queryByText('比较句')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Gramática · 1 punto'));
    expect(screen.getByText('比较句')).toBeTruthy();
  });

  it('no ocupa sitio cuando la lectura no declara gramática', async () => {
    expect((render(<GrammarNote points={[]} />) as any).UNSAFE_root).toBeUndefined();
  });

  it('añade el título en español del punto', async () => {
    await render(
      <GrammarNote
        points={[
          { code: '6.3.4', title: '比较句', title_es: 'Comparaciones', category: '句子' },
          { code: '4.1', title: '固定格式', title_es: 'Estructuras fijas', category: null as any },
        ]}
      />,
    );

    await fireEvent.press(screen.getByLabelText('Gramática · 2 puntos'));
    expect(screen.getByText('Comparaciones')).toBeTruthy();
    expect(screen.getByText('Estructuras fijas')).toBeTruthy();
  });
});
