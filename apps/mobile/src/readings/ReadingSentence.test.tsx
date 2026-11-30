import { fireEvent, render, screen } from '@testing-library/react-native';
import { ReadingSentence, tokenPinyin } from './ReadingSentence';

const sentence = {
  zh: '咖啡比茶贵。',
  pinyin: 'Kāfēi bǐ chá guì.',
  es: 'El café es más caro que el té.',
  tokens: [
    { id: 't0', text: '咖啡', type: 'word' as const, status: 'known', word: { id: 1, hanzi: '咖啡', pinyin: 'kāfēi' } },
    { id: 't1', text: '比', type: 'word' as const, status: 'target', word: { id: 2, hanzi: '比', pinyin: 'bǐ' } },
    { id: 't2', text: '。', type: 'punctuation' as const, word: null },
  ],
} as any;

function flatStyle(element: { props: Record<string, any> }) {
  const style = element.props.style;
  return Array.isArray(style) ? Object.assign({}, ...style.flat().filter(Boolean)) : style;
}

describe('ReadingSentence', () => {
  it('no pone botones debajo de cada frase', async () => {
    await render(<ReadingSentence sentence={sentence} onSelectToken={jest.fn()} />);

    expect(screen.queryByText('Traducir')).toBeNull();
    expect(screen.queryByText('Leer desde aquí')).toBeNull();
  });

  it('con pinyin «Todo», cada palabra lleva el suyo encima, no una línea suelta', async () => {
    await render(<ReadingSentence sentence={sentence} display={{ pinyin: 'all' }} onSelectToken={jest.fn()} />);

    expect(screen.getByText('kāfēi')).toBeTruthy();
    expect(screen.getByText('bǐ')).toBeTruthy();
    expect(screen.queryByText('Kāfēi bǐ chá guì.')).toBeNull();
  });

  it('con pinyin «Palabras nuevas», no lo pone sobre lo que ya conoces', async () => {
    await render(<ReadingSentence sentence={sentence} display={{ pinyin: 'new' }} onSelectToken={jest.fn()} />);

    expect(screen.queryByText('kāfēi')).toBeNull();
    expect(screen.getByText('bǐ')).toBeTruthy();
  });

  it('sin pinyin no enseña ninguno', async () => {
    await render(<ReadingSentence sentence={sentence} onSelectToken={jest.fn()} />);

    expect(screen.queryByText('kāfēi')).toBeNull();
    expect(screen.queryByText('bǐ')).toBeNull();
  });

  it('una palabra sin diccionario (un nombre) toma su pinyin de pinyin-pro', () => {
    expect(tokenPinyin({ id: 'x', text: '小明', type: 'unknown', word: null } as any)).toBe('xiǎomíng');
  });

  it('avisa de qué token se ha tocado', async () => {
    const onSelectToken = jest.fn();
    await render(<ReadingSentence sentence={sentence} onSelectToken={onSelectToken} />);

    await fireEvent.press(screen.getByLabelText('比'));

    expect(onSelectToken).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }));
  });

  it('la puntuación no es pulsable', async () => {
    await render(<ReadingSentence sentence={sentence} onSelectToken={jest.fn()} />);

    expect(screen.queryByLabelText('。')).toBeNull();
  });

  it('mantener pulsada una palabra selecciona la frase', async () => {
    const onLongPress = jest.fn();
    await render(<ReadingSentence sentence={sentence} onSelectToken={jest.fn()} onLongPress={onLongPress} />);

    await fireEvent(screen.getByLabelText('咖啡'), 'longPress');

    expect(onLongPress).toHaveBeenCalled();
  });

  it('seleccionada, enseña la traducción y las acciones de la frase', async () => {
    const onListen = jest.fn();
    const onPlayFrom = jest.fn();
    const onCloseActions = jest.fn();
    await render(
      <ReadingSentence
        sentence={sentence}
        selected
        onSelectToken={jest.fn()}
        onListen={onListen}
        onPlayFrom={onPlayFrom}
        onCloseActions={onCloseActions}
      />,
    );

    expect(screen.getByText('El café es más caro que el té.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Escuchar'));
    await fireEvent.press(screen.getByText('Seguir desde aquí'));
    await fireEvent.press(screen.getByLabelText('Cerrar las opciones de la frase'));
    expect(onListen).toHaveBeenCalled();
    expect(onPlayFrom).toHaveBeenCalled();
    expect(onCloseActions).toHaveBeenCalled();
  });

  it('sin seleccionar, la traducción sólo se ve si se pide «Siempre visible»', async () => {
    const { rerender } = await render(<ReadingSentence sentence={sentence} onSelectToken={jest.fn()} />);
    expect(screen.queryByText('El café es más caro que el té.')).toBeNull();

    await rerender(<ReadingSentence sentence={sentence} display={{ translation: 'always' }} onSelectToken={jest.fn()} />);
    expect(screen.getByText('El café es más caro que el té.')).toBeTruthy();
  });

  it('distingue la palabra objetivo y la que estudias; lo conocido va en el color del texto', async () => {
    const tokens = [
      { id: 't0', text: '我', type: 'word', status: 'known', word: { id: 1 } },
      { id: 't1', text: '咖啡', type: 'word', status: 'learning', word: { id: 2 } },
      { id: 't2', text: '比', type: 'word', status: 'target', word: { id: 3 } },
      { id: 't3', text: '图书馆', type: 'word', status: 'unknown', word: null },
    ];
    await render(<ReadingSentence sentence={{ ...sentence, tokens }} onSelectToken={jest.fn()} />);

    const color = (text: string) => flatStyle(screen.getByText(text)).color;
    expect(color('我')).toBe(color('图书馆'));
    expect(new Set([color('我'), color('咖啡'), color('比')]).size).toBe(3);
  });

  it('con «Colorear palabras» apagado, todo va en el color del texto', async () => {
    await render(<ReadingSentence sentence={sentence} display={{ colorize: false }} onSelectToken={jest.fn()} />);

    expect(flatStyle(screen.getByText('比')).color).toBe(flatStyle(screen.getByText('咖啡')).color);
  });

  it('el tamaño del texto sigue el ajuste', async () => {
    const { rerender } = await render(<ReadingSentence sentence={sentence} onSelectToken={jest.fn()} />);
    const normal = flatStyle(screen.getByText('比')).fontSize;

    await rerender(<ReadingSentence sentence={sentence} display={{ textScale: 1.3 }} onSelectToken={jest.fn()} />);
    expect(flatStyle(screen.getByText('比')).fontSize).toBeGreaterThan(normal);
  });

  it('no subraya ni marca las palabras que no están en tus tarjetas', async () => {
    const withUnknown = {
      ...sentence,
      tokens: [{ id: 'u0', text: '咖啡', type: 'word' as const, status: 'unknown', word: { id: 1 } }],
    } as any;
    await render(<ReadingSentence sentence={withUnknown} onSelectToken={jest.fn()} />);

    expect(flatStyle(screen.getByText('咖啡')).textDecorationLine).toBeUndefined();
    expect(screen.getByLabelText('咖啡').props.accessibilityHint).toMatch(/no está/i);
  });

  it('la puntuación de cierre va pegada a la palabra anterior y no empieza línea', async () => {
    await render(<ReadingSentence sentence={sentence} onSelectToken={jest.fn()} />);

    expect(screen.getByTestId('token-group-t1')).toHaveTextContent('比。');
  });

  it('la puntuación de apertura va pegada a la palabra siguiente', async () => {
    const quoted = {
      ...sentence,
      tokens: [
        { id: 'q0', text: '“', type: 'punctuation' as const, word: null },
        { id: 'q1', text: '你好', type: 'word' as const, word: { id: 3 } },
        { id: 'q2', text: '”', type: 'punctuation' as const, word: null },
      ],
    } as any;
    await render(<ReadingSentence sentence={quoted} onSelectToken={jest.fn()} />);

    expect(screen.getByTestId('token-group-q1')).toHaveTextContent('“你好”');
  });
});
