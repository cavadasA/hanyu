import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { emptyState } from '@hanyu/domain';
import type { DueCard } from '@hanyu/data';
import { FlashCardView } from './FlashCardView';

jest.mock('../theme/ThemeProvider', () => ({
  useTheme: () => ({
    colors: {
      bg: '#fff',
      surface: '#f5f5f5',
      border: '#ddd',
      text: '#111',
      textMuted: '#666',
      vermilion: '#c93624',
      gold: '#d97706',
      onAccent: '#fff',
      success: '#16803c',
    },
  }),
}));

jest.mock('../lib/useSupportLanguage', () => ({
  useSupportLanguage: () => 'es',
}));

jest.mock('../audio/useSpeech', () => ({
  useSpeech: () => ({ speak: jest.fn(), stop: jest.fn() }),
}));

const baseCard: DueCard = {
  id: 'card-1',
  user_id: 'user-1',
  word_id: 1,
  skill: 'recognition',
  scheduling: emptyState(new Date('2026-09-03T10:00:00.000Z')),
  version: 1,
  hanzi: '还',
  pinyin: 'huán',
  meaning_es: 'devolver; restituir',
  meaning_en: 'to pay back; to return',
  hsk_level: 3,
};

describe('FlashCardView', () => {
  it('las valoraciones que vuelven en la sesión lo dicen en vez de prometer un intervalo', async () => {
    await render(
      <FlashCardView
        card={baseCard}
        mode="review"
        revealed
        onRate={jest.fn()}
        intervals={{ again: 1, hard: 6, good: 10, easy: 3 * 24 * 60 }}
        returnsInSession={{ again: true, hard: true, good: false, easy: false }}
      />,
    );

    expect(screen.getAllByText('al final de la sesión')).toHaveLength(2);
    expect(screen.queryByText('6 min')).toBeNull();
    expect(screen.getByText('10 min')).toBeTruthy();
    expect(screen.getByText('3 d')).toBeTruthy();
  });

  it('muestra la forma tradicional, el clasificador y la frase de origen al revelar', async () => {
    const card = {
      ...baseCard,
      traditional: '還',
      sense_index: 2,
      classifier: '次',
      context: { sentence: '我明天还你钱。', source_kind: 'reading' as const, source_id: 'r1' },
    };

    await render(<FlashCardView card={card} mode="recognition" revealed onRate={jest.fn()} />);

    expect(screen.getByText('繁 還')).toBeTruthy();
    expect(screen.getByText('量 次')).toBeTruthy();
    expect(screen.getByText('我明天还你钱。')).toBeTruthy();
  });

  // La tarjeta de 右 decía «Variantes: 右»: la lista de variantes incluye la
  // propia forma escrita, y una tradicional igual a la simplificada no aporta.
  it('no repite la propia palabra como variante ni como tradicional', async () => {
    const card = { ...baseCard, hanzi: '右', traditional: '右', variants: ['右'] };

    await render(<FlashCardView card={card} mode="recognition" revealed onRate={jest.fn()} />);

    expect(screen.queryByText(/Variantes/)).toBeNull();
    expect(screen.queryByText('繁 右')).toBeNull();
  });

  it('enseña las variantes que son otra forma', async () => {
    const card = { ...baseCard, hanzi: '里', variants: ['里', '裡'] };

    await render(<FlashCardView card={card} mode="recognition" revealed onRate={jest.fn()} />);

    expect(screen.getByText('Variantes: 裡')).toBeTruthy();
  });

  it('distingue las acepciones de la misma forma escrita', async () => {
    const card = { ...baseCard, sense_index: 2 };

    await render(<FlashCardView card={card} mode="recognition" revealed onRate={jest.fn()} />);

    expect(screen.getByLabelText('Acepción 2')).toBeTruthy();
  });

  it('mantiene el resultado escrito visible hasta que el usuario continúa', async () => {
    const onRate = jest.fn();
    await render(<FlashCardView card={baseCard} mode="recall" onRate={onRate} />);

    await fireEvent.changeText(screen.getByPlaceholderText('Escribe la respuesta'), '还');
    await fireEvent.press(screen.getByRole('button', { name: 'Comprobar' }));

    expect(onRate).not.toHaveBeenCalled();
    expect(screen.getByText('Correcto')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));

    expect(onRate).toHaveBeenCalledWith('easy', expect.any(Number));
  });

  it('permite corregir un fallo escrito y valora una sola vez al continuar', async () => {
    const onRate = jest.fn();
    await render(<FlashCardView card={baseCard} mode="recall" onRate={onRate} />);

    await fireEvent.changeText(screen.getByPlaceholderText('Escribe la respuesta'), '学');
    await fireEvent.press(screen.getByRole('button', { name: 'Comprobar' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Sí que lo sabía' }));

    expect(onRate).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));

    expect(onRate).toHaveBeenCalledTimes(1);
    expect(onRate).toHaveBeenCalledWith('hard', expect.any(Number));
  });

  it('resetea input y veredicto al cambiar a la tarjeta siguiente', async () => {
    const onRate = jest.fn();
    const nextCard = { ...baseCard, id: 'card-2', hanzi: '学' };
    const view = await render(<FlashCardView card={baseCard} mode="recall" onRate={onRate} />);

    await fireEvent.changeText(screen.getByPlaceholderText('Escribe la respuesta'), '还');
    await fireEvent.press(screen.getByRole('button', { name: 'Comprobar' }));
    expect(screen.getByText('Correcto')).toBeTruthy();

    await view.rerender(<FlashCardView card={nextCard} mode="recall" onRate={onRate} />);

    expect(screen.getByPlaceholderText('Escribe la respuesta').props.value).toBe('');
    expect(screen.queryByText('Correcto')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Continuar' })).toBeNull();
  });

  it('oculta las pistas de recuperación durante un Exam', async () => {
    await render(
      <FlashCardView
        card={baseCard}
        mode="exam"
        skill="recall"
        allowHints={false}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Ver una pista' })).toBeNull();
    expect(screen.getByPlaceholderText('Escribe la respuesta')).toBeTruthy();
  });

  // P6: el botón destacado era «Fácil», y empujaba a sobrevalorar lo que se sabe.
  it('destaca «Bien», la respuesta normal, y no «Fácil»', async () => {
    await render(<FlashCardView card={baseCard} mode="recognition" revealed onRate={jest.fn()} />);

    const background = (name: string) =>
      StyleSheet.flatten(screen.getByRole('button', { name }).props.style).backgroundColor;
    expect(background('Bien')).toBe('#c93624');
    expect(background('Fácil')).not.toBe('#c93624');
    expect(background('Otra vez')).not.toBe('#c93624');
  });
});
