import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { createAudioPlayer } from 'expo-audio';
import { ReadingDetailScreen } from './ReadingDetailScreen';

const mockGetReading = jest.fn();
const mockCompleteReading = jest.fn();
const mockMarkRead = jest.fn();
const mockGetReadingProgress = jest.fn();
const mockToggleBookmark = jest.fn();
const mockSaveReadingProgress = jest.fn();
const mockSpeakSentences = jest.fn();
const mockStop = jest.fn();
let mockReadingId = 'reading-1';
let mockPinyinParam: string | undefined;

const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: mockReadingId, pinyin: mockPinyinParam }),
  useRouter: () => ({ back: mockBack, canGoBack: () => true, replace: jest.fn() }),
}));

/** Simula llegar con el scroll al final del texto. */
async function scrollToEndOfText(view: Awaited<ReturnType<typeof render>>) {
  await fireEvent(view.getByTestId('reading-text'), 'layout', { nativeEvent: { layout: { x: 0, y: 100, width: 300, height: 300 } } });
  await fireEvent.scroll(view.getByTestId('reading-scroll'), {
    nativeEvent: { contentOffset: { y: 600 }, layoutMeasurement: { height: 800 }, contentSize: { height: 1400 } },
  });
}

jest.mock('../lib/data', () => ({
  getData: () => ({
    readings: {
      getReading: (...args: unknown[]) => mockGetReading(...args),
      completeReading: (...args: unknown[]) => mockCompleteReading(...args),
      markRead: (...args: unknown[]) => mockMarkRead(...args),
      getReadingProgress: (...args: unknown[]) => mockGetReadingProgress(...args),
      toggleBookmark: (...args: unknown[]) => mockToggleBookmark(...args),
      saveReadingProgress: (...args: unknown[]) => mockSaveReadingProgress(...args),
    },
    flashcards: {
      addCard: jest.fn(),
    },
  }),
}));

jest.mock('../audio/useSpeech', () => ({
  useSpeech: () => ({
    speakSentences: (...args: unknown[]) => mockSpeakSentences(...args),
    stop: mockStop,
  }),
  ensureMediaAudioSession: () => Promise.resolve(),
}));

describe('ReadingDetailScreen', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    mockBack.mockReset();
    mockGetReading.mockReset();
    mockCompleteReading.mockReset();
    mockMarkRead.mockReset();
    mockGetReadingProgress.mockReset();
    mockToggleBookmark.mockReset();
    mockSaveReadingProgress.mockReset();
    mockSpeakSentences.mockReset();
    mockStop.mockReset();
    mockReadingId = 'reading-1';
    mockPinyinParam = undefined;
  });

  it('carga una lectura, activa el pinyin desde «Aa» y envía las respuestas una vez', async () => {
    mockGetReading.mockResolvedValue({
      id: 'reading-1',
      slug: 'reading-1',
      title: 'Ordering tea',
      hsk_level: 1,
      format: 'short_text',
      topic: 'compras',
      series: null,
      series_index: null,
      audio_kind: 'tts',
      sentence_audio: [null],
      content: '我要茶。',
      pinyin_text: 'wo yao cha.',
      sentences: [{ zh: '我要茶。', pinyin: 'wo yao cha.', es: 'Quiero té.' }],
      tokens: [
        {
          id: 't0',
          text: '我',
          type: 'word',
          word: {
            id: 1,
            hanzi: '我',
            pinyin: 'wo',
            meaning_en: 'I',
            meaning_es: null,
            hsk_level: 1,
            pos: 'pronoun',
            frequency: null,
            in_srs: true,
          },
        },
      ],
      questions: [
        {
          id: 'q1',
          prompt: 'What does the speaker want?',
          options: [
            { id: 'A', text: 'Coffee' },
            { id: 'B', text: 'Tea' },
          ],
        },
      ],
    });
    mockCompleteReading.mockResolvedValue({
      score: 1,
      total: 1,
      results: [
        {
          question_id: 'q1',
          selected_option_id: 'B',
          correct_option_id: 'B',
          correct: true,
        },
      ],
    });

    const view = await render(<ReadingDetailScreen />);

    await waitFor(() => expect(view.getByText('Ordering tea')).toBeTruthy());
    expect(view.getByLabelText('Escuchar la lectura')).toBeTruthy();

    await fireEvent.press(view.getByLabelText('Ajustes de lectura'));
    await fireEvent.press(view.getByText('Todo'));
    await fireEvent.press(view.getByText('Hecho'));

    expect(view.getByRole('button', { name: 'Enviar respuestas' }).props.accessibilityState)
      .toMatchObject({ disabled: true });

    await fireEvent.press(view.getByRole('button', { name: 'Tea' }));
    await fireEvent.press(view.getByRole('button', { name: 'Enviar respuestas' }));
    await fireEvent.press(view.getByRole('button', { name: 'Enviar respuestas' }));

    await waitFor(() => expect(view.getByText('Aciertos: 1/1')).toBeTruthy());
    expect(mockGetReading).toHaveBeenCalledWith('reading-1');
    expect(mockCompleteReading).toHaveBeenCalledTimes(1);
    expect(mockCompleteReading).toHaveBeenCalledWith('reading-1', { q1: 'B' });
    expect(mockMarkRead).toHaveBeenCalledWith('reading-1', { pinyinShown: true });
  });

  it('avisa de que el audio es sintético cuando lo es', async () => {
    mockGetReading.mockResolvedValue({
      id: 'reading-1',
      slug: 'reading-1',
      title: 'Ordering tea',
      hsk_level: 1,
      format: 'short_text',
      topic: 'compras',
      series: null,
      series_index: null,
      audio_kind: 'tts',
      sentence_audio: [null],
      content: '我要茶。',
      pinyin_text: null,
      sentences: [{ zh: '我要茶。', pinyin: '', es: 'Quiero té.' }],
      tokens: [],
      questions: [],
    });

    const view = await render(<ReadingDetailScreen />);

    await waitFor(() => expect(view.getByText('Voz sintética')).toBeTruthy());
  });

  it('no avisa cuando la grabación es humana', async () => {
    mockGetReading.mockResolvedValue({
      id: 'reading-1',
      slug: 'reading-1',
      title: 'Ordering tea',
      hsk_level: 1,
      format: 'short_text',
      topic: 'compras',
      series: null,
      series_index: null,
      audio_kind: 'human',
      sentence_audio: [{ url: 'https://example.test/media/a.m4a', duration_ms: 1200 }],
      content: '我要茶。',
      pinyin_text: null,
      sentences: [{ zh: '我要茶。', pinyin: '', es: 'Quiero té.' }],
      tokens: [],
      questions: [],
    });

    const view = await render(<ReadingDetailScreen />);

    await waitFor(() => expect(view.getByText('Ordering tea')).toBeTruthy());
    expect(view.queryByText('Voz sintética')).toBeNull();
    expect(view.queryByText('Voz neuronal')).toBeNull();
  });

  it('una lectura con voz neuronal tiene la barra de audio con su velocidad y su nota', async () => {
    mockGetReading.mockResolvedValue(readingWithClips());

    const view = await render(<ReadingDetailScreen />);
    await waitFor(() => expect(view.getByText('Ordering tea')).toBeTruthy());

    expect(view.getByLabelText('Escuchar la lectura')).toBeTruthy();
    expect(view.getByText('Frase 1/2')).toBeTruthy();
    expect(view.getByLabelText(/Velocidad 1×/)).toBeTruthy();
    expect(view.queryByText('Reproducir')).toBeNull();
    expect(view.getByText('Voz neuronal')).toBeTruthy();
    expect(view.queryByText('Voz sintética')).toBeNull();
  });

  it('con clips, reproduce el clip de la frase y no la voz del dispositivo', async () => {
    mockGetReading.mockResolvedValue(readingWithClips());
    const player = { play: jest.fn(), remove: jest.fn(), setPlaybackRate: jest.fn(), addListener: jest.fn(() => ({ remove: jest.fn() })) };
    (createAudioPlayer as jest.Mock).mockReturnValue(player);

    const view = await render(<ReadingDetailScreen />);
    await waitFor(() => expect(view.getByText('Ordering tea')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Escuchar la lectura'));
    await act(async () => {
      await Promise.resolve();
    });

    expect(createAudioPlayer).toHaveBeenCalledWith({ uri: 'https://example.test/media/a.m4a' });
    expect(player.play).toHaveBeenCalled();
    expect(mockSpeakSentences).not.toHaveBeenCalled();
    expect(view.getByTestId('sentence-0').props.accessibilityState.selected).toBe(true);
  });

  it('dice qué frase no tiene el audio descargado en vez de saltarla', async () => {
    mockGetReading.mockResolvedValue({
      ...readingWithClips(),
      sentence_audio: [null, { url: 'file:///audio/b.m4a', duration_ms: 1500 }],
    });

    const view = await render(<ReadingDetailScreen />);
    await waitFor(() => expect(view.getByText('Ordering tea')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Escuchar la lectura'));
    await act(async () => {
      await Promise.resolve();
    });

    expect(view.getByText('Falta el audio de la frase 1: conéctate para descargarlo.')).toBeTruthy();
    expect(mockSpeakSentences).not.toHaveBeenCalled();
  });

  it('resalta la frase que está sonando', async () => {
    mockGetReading.mockResolvedValue(readingForAudio());
    mockSpeakSentences.mockImplementation((_sentences, fromIndex, options) => {
      options.onSentence(fromIndex);
      return jest.fn();
    });

    const view = await render(<ReadingDetailScreen />);
    await waitFor(() => expect(view.getByText('Ordering tea')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Escuchar la lectura'));

    expect(view.getByTestId('sentence-0').props.accessibilityState.selected).toBe(true);
  });

  it('guarda la última frase que realmente empezó a sonar sin retroceder', async () => {
    const sentenceCallbacks: Array<{ onSentence(index: number | null): void }> = [];
    mockGetReading.mockResolvedValue(readingForAudio());
    mockSpeakSentences.mockImplementation((_sentences, fromIndex, options) => {
      sentenceCallbacks.push(options);
      options.onSentence(fromIndex);
      return jest.fn();
    });

    const view = await render(<ReadingDetailScreen />);
    await waitFor(() => expect(view.getByText('Ordering tea')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Escuchar la lectura'));
    await act(async () => {
      sentenceCallbacks[0].onSentence(1);
      sentenceCallbacks[0].onSentence(0);
    });

    expect(mockSaveReadingProgress).toHaveBeenCalledWith('reading-1', 1);
    expect(mockSaveReadingProgress.mock.calls).toEqual([
      ['reading-1', 0],
      ['reading-1', 1],
    ]);
  });

  it('«Seguir desde aquí» en una frase empieza por ella, con la velocidad elegida', async () => {
    mockGetReading.mockResolvedValue(readingForAudio());
    mockSpeakSentences.mockImplementation((_sentences, fromIndex, options) => {
      options.onSentence(fromIndex);
      return jest.fn();
    });

    const view = await render(<ReadingDetailScreen />);
    await waitFor(() => expect(view.getByText('Ordering tea')).toBeTruthy());
    await fireEvent.press(view.getByLabelText(/Velocidad 1×/));
    await fireEvent(view.getByTestId('sentence-1'), 'longPress');
    await fireEvent.press(view.getByText('Seguir desde aquí'));

    expect(mockSpeakSentences).toHaveBeenCalledWith(
      ['我要茶。', '咖啡比茶贵。'],
      1,
      expect.objectContaining({ rate: 1.25 }),
    );
  });

  it('«Escuchar» en una frase suena sólo esa', async () => {
    mockGetReading.mockResolvedValue(readingForAudio());
    mockSpeakSentences.mockReturnValue(jest.fn());

    const view = await render(<ReadingDetailScreen />);
    await waitFor(() => expect(view.getByText('Ordering tea')).toBeTruthy());
    await fireEvent(view.getByTestId('sentence-1'), 'longPress');
    await fireEvent.press(view.getByText('Escuchar'));

    expect(mockSpeakSentences).toHaveBeenCalledWith(['咖啡比茶贵。'], 0, expect.anything());
  });

  it('mantener pulsada una frase la traduce y guarda progreso sin ponerla a sonar', async () => {
    mockGetReading.mockResolvedValue(readingForAudio());
    mockSpeakSentences.mockReturnValue(jest.fn());

    const view = await render(<ReadingDetailScreen />);
    await waitFor(() => expect(view.getByText('Ordering tea')).toBeTruthy());
    await fireEvent(view.getByTestId('sentence-0'), 'longPress');

    expect(view.getByText('Quiero té.')).toBeTruthy();
    expect(view.getByLabelText('Escuchar la lectura')).toBeTruthy();
    expect(mockSaveReadingProgress).toHaveBeenCalledWith('reading-1', 0);
    expect(mockSpeakSentences).not.toHaveBeenCalled();
  });

  it('la barra pasa de frase sin sonar y luego reproduce desde ahí', async () => {
    mockGetReading.mockResolvedValue(readingForAudio());
    mockSpeakSentences.mockReturnValue(jest.fn());

    const view = await render(<ReadingDetailScreen />);
    await waitFor(() => expect(view.getByText('Ordering tea')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Frase siguiente'));
    expect(view.getByText('Frase 2/2')).toBeTruthy();
    await fireEvent.press(view.getByLabelText('Escuchar la lectura'));

    expect(mockSpeakSentences).toHaveBeenCalledWith(['我要茶。', '咖啡比茶贵。'], 1, expect.anything());
  });

  it('para el audio al salir de la pantalla', async () => {
    mockGetReading.mockResolvedValue(readingForAudio());
    mockSpeakSentences.mockReturnValue(jest.fn());

    const view = await render(<ReadingDetailScreen />);
    await waitFor(() => expect(view.getByText('Ordering tea')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Escuchar la lectura'));
    view.unmount();

    expect(mockStop).toHaveBeenCalled();
  });

  it('muestra el marcador y permite quitarlo', async () => {
    mockGetReading.mockResolvedValue(readingForAudio());
    mockGetReadingProgress.mockResolvedValue({
      reading_slug: 'reading-1',
      bookmarked: true,
      last_sentence: 1,
      finished_at: null,
      updated_at: '2026-09-05T00:00:00Z',
    });
    mockToggleBookmark.mockResolvedValue({ bookmarked: false });

    const view = await render(<ReadingDetailScreen />);
    await waitFor(() => expect(view.getByText('Ordering tea')).toBeTruthy());
    expect(view.getByLabelText('Quitar de marcadores')).toBeTruthy();
    expect(view.getByLabelText('Continuar desde la frase 2')).toBeTruthy();

    await fireEvent.press(view.getByLabelText('Quitar de marcadores'));

    expect(mockToggleBookmark).toHaveBeenCalledWith('reading-1');
  });

  it('se marca como leída sola al llegar al final del texto, una sola vez', async () => {
    mockGetReading.mockResolvedValue(readingForAudio());
    mockGetReadingProgress.mockResolvedValue({
      reading_slug: 'reading-1', bookmarked: false, last_sentence: 0, finished_at: null,
      updated_at: '2026-09-05T00:00:00Z',
    });
    mockMarkRead.mockResolvedValue({
      reading_slug: 'reading-1', bookmarked: false, last_sentence: 0,
      finished_at: '2026-09-05T00:00:00Z', updated_at: '2026-09-05T00:00:00Z',
    });

    const view = await render(<ReadingDetailScreen />);
    await waitFor(() => expect(view.getByText('Ordering tea')).toBeTruthy());
    expect(view.queryByText('Marcar como leída')).toBeNull();
    await scrollToEndOfText(view);
    await scrollToEndOfText(view);

    await waitFor(() => expect(mockMarkRead).toHaveBeenCalledWith('reading-1', { pinyinShown: false }));
    expect(mockMarkRead).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(view.getByText('Leída')).toBeTruthy());
  });

  it('se marca como leída al sonar la última frase', async () => {
    mockGetReading.mockResolvedValue(readingForAudio());
    mockGetReadingProgress.mockResolvedValue({
      reading_slug: 'reading-1', bookmarked: false, last_sentence: 0, finished_at: null,
      updated_at: '2026-09-05T00:00:00Z',
    });
    mockMarkRead.mockResolvedValue({
      reading_slug: 'reading-1', bookmarked: false, last_sentence: 1,
      finished_at: '2026-09-05T00:00:00Z', updated_at: '2026-09-05T00:00:00Z',
    });
    mockSpeakSentences.mockImplementation((_sentences, _fromIndex, options) => {
      options.onSentence(1);
      return jest.fn();
    });

    const view = await render(<ReadingDetailScreen />);
    await waitFor(() => expect(view.getByText('Ordering tea')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Escuchar la lectura'));

    await waitFor(() => expect(mockMarkRead).toHaveBeenCalledWith('reading-1', { pinyinShown: false }));
  });

  it('«Volver» vuelve a la pantalla anterior', async () => {
    mockGetReading.mockResolvedValue(readingForAudio());

    const view = await render(<ReadingDetailScreen />);
    await waitFor(() => expect(view.getByText('Ordering tea')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Volver'));

    expect(mockBack).toHaveBeenCalled();
  });

  it('enseña el título de la lectura en español bajo el chino', async () => {
    mockGetReading.mockResolvedValue({ ...readingForAudio(), title: '奶奶来了', title_es: 'Viene la abuela' });

    const view = await render(<ReadingDetailScreen />);

    await waitFor(() => expect(view.getByText('奶奶来了')).toBeTruthy());
    expect(view.getByText('Viene la abuela')).toBeTruthy();
  });

  // P7: la lectura con ayuda que propone Hoy se abre con el pinyin visible.
  it('con pinyin=1 arranca con el pinyin visible', async () => {
    mockPinyinParam = '1';
    mockGetReading.mockResolvedValue({
      ...readingForAudio(),
      sentences: [{
        zh: '我要茶。',
        pinyin: 'Wǒ yào chá.',
        es: 'Quiero té.',
        tokens: [{ id: 't0', text: '我', type: 'word', status: 'known', word: { id: 1, hanzi: '我', pinyin: 'wǒ' } }],
      }],
    });

    const view = await render(<ReadingDetailScreen />);

    await waitFor(() => expect(view.getByText('wǒ')).toBeTruthy());
  });

  it('muestra el error al fallar el marcador', async () => {
    mockGetReading.mockResolvedValue(readingForAudio());
    mockGetReadingProgress.mockResolvedValue({
      reading_slug: 'reading-1', bookmarked: true, last_sentence: 0, finished_at: null,
      updated_at: '2026-09-05T00:00:00Z',
    });
    mockToggleBookmark.mockRejectedValue(new Error('Failed to fetch'));

    const view = await render(<ReadingDetailScreen />);
    await waitFor(() => expect(view.getByLabelText('Quitar de marcadores')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Quitar de marcadores'));

    await waitFor(() => expect(view.getByText('Sin conexión. Revisa la red e inténtalo de nuevo.')).toBeTruthy());
  });

  it('detiene el audio al cambiar de lectura en la misma ruta', async () => {
    mockGetReading.mockImplementation((readingId: string) => Promise.resolve({
      ...readingForAudio(), id: readingId, slug: readingId, title: readingId,
    }));
    mockSpeakSentences.mockReturnValue(jest.fn());

    const view = await render(<ReadingDetailScreen />);
    await waitFor(() => expect(view.getByText('reading-1')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Escuchar la lectura'));
    mockReadingId = 'reading-2';
    await act(async () => {
      view.rerender(<ReadingDetailScreen />);
      await Promise.resolve();
    });

    await waitFor(() => expect(view.getByText('reading-2')).toBeTruthy());
    expect(mockGetReading).toHaveBeenCalledWith('reading-2');
    expect(mockStop).toHaveBeenCalled();
  });
});

function readingForAudio() {
  return {
    id: 'reading-1',
    slug: 'reading-1',
    title: 'Ordering tea',
    hsk_level: 1,
    format: 'short_text',
    topic: 'compras',
    series: null,
    series_index: null,
    audio_kind: 'tts',
    sentence_audio: [null, null],
    content: '我要茶。咖啡比茶贵。',
    sentences: [
      { zh: '我要茶。', pinyin: 'Wǒ yào chá.', es: 'Quiero té.', tokens: [] },
      { zh: '咖啡比茶贵。', pinyin: 'Kāfēi bǐ chá guì.', es: 'El café es más caro que el té.', tokens: [] },
    ],
    grammar_points: [],
    target_words: [],
    target_grammar: [],
    tokens: [],
    questions: [],
  };
}

function readingWithClips() {
  return {
    ...readingForAudio(),
    audio_kind: 'neural',
    sentence_audio: [
      { url: 'https://example.test/media/a.m4a', duration_ms: 1200 },
      { url: 'https://example.test/media/b.m4a', duration_ms: 1500 },
    ],
  };
}
