import { fireEvent, render, screen } from '@testing-library/react-native';
import { ReadingSentence } from './ReadingSentence';

const sentence = {
  zh: '咖啡比茶贵。',
  pinyin: 'Kāfēi bǐ chá guì.',
  es: 'El café es más caro que el té.',
  tokens: [
    { id: 't0', text: '咖啡', type: 'word' as const, word: { id: 1, hanzi: '咖啡', pinyin: 'kāfēi' } },
    { id: 't1', text: '比', type: 'word' as const, word: { id: 2, hanzi: '比', pinyin: 'bǐ' } },
    { id: 't2', text: '。', type: 'punctuation' as const, word: null },
  ],
} as any;

describe('ReadingSentence', () => {
  it('muestra el pinyin una sola vez, junto a su frase', async () => {
    await render(<ReadingSentence sentence={sentence} showPinyin onSelectToken={jest.fn()} />);

    expect(screen.getAllByText('Kāfēi bǐ chá guì.')).toHaveLength(1);
  });

  it('no muestra pinyin cuando está desactivado', async () => {
    await render(<ReadingSentence sentence={sentence} showPinyin={false} onSelectToken={jest.fn()} />);

    expect(screen.queryByText('Kāfēi bǐ chá guì.')).toBeNull();
  });

  it('avisa de qué token se ha tocado', async () => {
    const onSelectToken = jest.fn();
    await render(<ReadingSentence sentence={sentence} showPinyin={false} onSelectToken={onSelectToken} />);

    await fireEvent.press(screen.getByLabelText('比'));

    expect(onSelectToken).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }));
  });

  it('no subraya ni marca las palabras que no están en tus tarjetas: son el estado normal del texto', async () => {
    const withUnknown = {
      ...sentence,
      tokens: [{ id: 'u0', text: '咖啡', type: 'word' as const, status: 'unknown', word: { id: 1 } }],
    } as any;
    await render(<ReadingSentence sentence={withUnknown} showPinyin={false} onSelectToken={jest.fn()} />);

    const glyph = screen.getByText('咖啡');
    const flat = Array.isArray(glyph.props.style)
      ? Object.assign({}, ...glyph.props.style.filter(Boolean))
      : glyph.props.style;
    expect(flat.textDecorationLine).toBeUndefined();
    expect(screen.queryByTestId('unknown-mark-u0')).toBeNull();
  });

  it('la puntuación de cierre va pegada a la palabra anterior y no empieza línea', async () => {
    await render(<ReadingSentence sentence={sentence} showPinyin={false} onSelectToken={jest.fn()} />);

    const group = screen.getByTestId('token-group-t1');
    expect(group).toHaveTextContent('比。');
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
    await render(<ReadingSentence sentence={quoted} showPinyin={false} onSelectToken={jest.fn()} />);

    expect(screen.getByTestId('token-group-q1')).toHaveTextContent('“你好”');
  });

  it('la puntuación no es pulsable', async () => {
    await render(<ReadingSentence sentence={sentence} showPinyin={false} onSelectToken={jest.fn()} />);

    expect(screen.queryByLabelText('。')).toBeNull();
  });

  it('muestra la traducción solo al tocar la frase', async () => {
    await render(<ReadingSentence sentence={sentence} showPinyin={false} onSelectToken={jest.fn()} />);

    expect(screen.queryByText('El café es más caro que el té.')).toBeNull();

    const translationButton = screen.getByLabelText('Traducir la frase');
    expect(translationButton.props.accessible).not.toBe(false);
    expect(translationButton.props.accessibilityRole).toBe('button');
    await fireEvent.press(translationButton);

    expect(screen.getByText('El café es más caro que el té.')).toBeTruthy();
  });

  it('vuelve a esconderla al tocar otra vez', async () => {
    await render(<ReadingSentence sentence={sentence} showPinyin={false} onSelectToken={jest.fn()} />);

    await fireEvent.press(screen.getByLabelText('Traducir la frase'));
    await fireEvent.press(screen.getByLabelText('Traducir la frase'));

    expect(screen.queryByText('El café es más caro que el té.')).toBeNull();
  });

  it('distingue visualmente los cuatro estados', async () => {
    const tokens = [
      { id: 't0', text: '我', type: 'word', status: 'known', word: { id: 1 } },
      { id: 't1', text: '咖啡', type: 'word', status: 'learning', word: { id: 2 } },
      { id: 't2', text: '比', type: 'word', status: 'target', word: { id: 3 } },
      { id: 't3', text: '图书馆', type: 'word', status: 'unknown', word: null },
    ];

    await render(
      <ReadingSentence
        sentence={{ ...sentence, tokens }}
        showPinyin={false}
        onSelectToken={jest.fn()}
      />,
    );

    const colors = tokens.map(token => screen.getByText(token.text).props.style[1].color);
    expect(new Set(colors).size).toBe(4);
  });

  it('marca como desconocida la palabra sin tarjeta', async () => {
    const unknown = {
      ...sentence,
      tokens: [{ id: 't3', text: '图书馆', type: 'unknown' as const, word: null }],
    };

    await render(<ReadingSentence sentence={unknown} showPinyin={false} onSelectToken={jest.fn()} />);

    expect(screen.getByLabelText('图书馆').props.accessibilityHint).toMatch(/no está/i);
  });

  it('avisa también cuando una palabra del diccionario no tiene tarjeta', async () => {
    const dictionaryWord = {
      ...sentence,
      tokens: [{
        id: 't3',
        text: '图书馆',
        type: 'word' as const,
        status: 'unknown' as const,
        word: { id: 8, hanzi: '图书馆', pinyin: 'túshūguǎn' },
      }],
    };

    await render(<ReadingSentence sentence={dictionaryWord} showPinyin={false} onSelectToken={jest.fn()} />);

    expect(screen.getByLabelText('图书馆').props.accessibilityHint).toMatch(/no está/i);
  });
});
