import { fireEvent, render, screen } from '@testing-library/react-native';
import { ReaderPlayerBar } from './ReaderPlayerBar';

async function renderBar(overrides: Partial<Parameters<typeof ReaderPlayerBar>[0]> = {}) {
  const props = {
    playing: false,
    index: 0,
    total: 9,
    rate: 1 as const,
    resumeFrom: null,
    bottomInset: 0,
    onPlay: jest.fn(),
    onPause: jest.fn(),
    onPrev: jest.fn(),
    onNext: jest.fn(),
    onCycleRate: jest.fn(),
    ...overrides,
  };
  return { props, ...(await render(<ReaderPlayerBar {...props} />)) };
}

describe('ReaderPlayerBar', () => {
  it('dice en qué frase vas y reproduce con un botón', async () => {
    const { props } = await renderBar({ index: 2 });

    expect(screen.getByText('Frase 3/9')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Escuchar la lectura'));
    expect(props.onPlay).toHaveBeenCalled();
  });

  it('mientras suena, el botón pausa', async () => {
    const { props } = await renderBar({ playing: true });

    await fireEvent.press(screen.getByLabelText('Pausar'));
    expect(props.onPause).toHaveBeenCalled();
  });

  it('con una lectura a medias, el botón dice desde dónde sigue', async () => {
    await renderBar({ resumeFrom: 4, index: 4 });

    expect(screen.getByLabelText('Continuar desde la frase 5')).toBeTruthy();
  });

  it('no deja ir antes de la primera frase', async () => {
    await renderBar({ index: 0 });
    expect(screen.getByLabelText('Frase anterior').props.accessibilityState).toEqual(
      expect.objectContaining({ disabled: true }),
    );
  });

  it('no deja ir después de la última frase', async () => {
    await renderBar({ index: 8 });
    expect(screen.getByLabelText('Frase siguiente').props.accessibilityState).toEqual(
      expect.objectContaining({ disabled: true }),
    );
  });

  it('el botón de velocidad enseña la actual con coma y la cambia', async () => {
    const { props } = await renderBar({ rate: 0.75 });

    const rateButton = screen.getByLabelText("Velocidad 0,75×. Toca para cambiarla");
    expect(rateButton).toHaveTextContent('0,75×');
    await fireEvent.press(rateButton);
    expect(props.onCycleRate).toHaveBeenCalled();
  });
});
