import { fireEvent, render, screen } from '@testing-library/react-native';
import { ReaderSettingsSheet } from './ReaderSettingsSheet';
import { DEFAULT_READER_SETTINGS } from './readerSettings';

describe('ReaderSettingsSheet', () => {
  it('cambia el pinyin, la traducción y la velocidad', async () => {
    const onChange = jest.fn();
    await render(
      <ReaderSettingsSheet visible settings={DEFAULT_READER_SETTINGS} onChange={onChange} onClose={jest.fn()} />,
    );

    await fireEvent.press(screen.getByText('Palabras nuevas'));
    await fireEvent.press(screen.getByText('Siempre visible'));
    await fireEvent.press(screen.getByText('0,75×'));

    expect(onChange).toHaveBeenCalledWith({ pinyin: 'new' });
    expect(onChange).toHaveBeenCalledWith({ translation: 'always' });
    expect(onChange).toHaveBeenCalledWith({ rate: 0.75 });
  });

  it('agranda y achica el texto sin salirse de los tamaños previstos', async () => {
    const onChange = jest.fn();
    const { rerender } = await render(
      <ReaderSettingsSheet visible settings={DEFAULT_READER_SETTINGS} onChange={onChange} onClose={jest.fn()} />,
    );

    await fireEvent.press(screen.getByLabelText('Texto más grande'));
    expect(onChange).toHaveBeenLastCalledWith({ textScale: 1.15 });

    await rerender(
      <ReaderSettingsSheet
        visible
        settings={{ ...DEFAULT_READER_SETTINGS, textScale: 0.85 }}
        onChange={onChange}
        onClose={jest.fn()}
      />,
    );
    expect(screen.getByLabelText('Texto más pequeño').props.accessibilityState).toEqual(
      expect.objectContaining({ disabled: true }),
    );
  });

  it('«Hecho» cierra la hoja', async () => {
    const onClose = jest.fn();
    await render(
      <ReaderSettingsSheet visible settings={DEFAULT_READER_SETTINGS} onChange={jest.fn()} onClose={onClose} />,
    );

    await fireEvent.press(screen.getByText('Hecho'));

    expect(onClose).toHaveBeenCalled();
  });
});
