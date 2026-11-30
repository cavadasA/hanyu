import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_READER_SETTINGS,
  formatRate,
  loadReaderSettings,
  nextRate,
  parseReaderSettings,
  saveReaderSettings,
} from './readerSettings';

describe('readerSettings', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('sin nada guardado, usa los valores por defecto', async () => {
    expect(await loadReaderSettings()).toEqual(DEFAULT_READER_SETTINGS);
  });

  it('recuerda lo que eligió la persona entre lecturas', async () => {
    await saveReaderSettings({ ...DEFAULT_READER_SETTINGS, pinyin: 'new', rate: 0.75, textScale: 1.15 });

    expect(await loadReaderSettings()).toEqual(
      expect.objectContaining({ pinyin: 'new', rate: 0.75, textScale: 1.15 }),
    );
  });

  it('un valor guardado que no es válido vuelve a su valor por defecto, sin tirar los demás', () => {
    const parsed = parseReaderSettings(JSON.stringify({ pinyin: 'mucho', rate: 3, colorize: false }));

    expect(parsed.pinyin).toBe('off');
    expect(parsed.rate).toBe(1);
    expect(parsed.colorize).toBe(false);
    expect(parseReaderSettings('no es json')).toEqual(DEFAULT_READER_SETTINGS);
  });

  it('la velocidad se escribe con coma y el botón da la vuelta', () => {
    expect(formatRate(0.75)).toBe('0,75×');
    expect(formatRate(1)).toBe('1×');
    expect(nextRate(1)).toBe(1.25);
    expect(nextRate(1.25)).toBe(0.5);
  });
});
