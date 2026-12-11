import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { toUserMessage, type ReadingDetail, type ReadingProgress, type ReadingResult } from '@hanyu/data';
import { getData } from '../lib/data';
import { closeActivity } from '../navigation/leaveActivity';
import { useSpeech } from '../audio/useSpeech';
import { useSentencePlayer } from '../readings/useSentencePlayer';
import { ReadingQuestions } from '../readings/ReadingQuestions';
import { GrammarNote } from '../readings/GrammarNote';
import { ReadingText } from '../readings/ReadingText';
import { ReaderPlayerBar } from '../readings/ReaderPlayerBar';
import { ReaderSettingsSheet } from '../readings/ReaderSettingsSheet';
import { nextRate, useReaderSettings } from '../readings/readerSettings';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ErrorBanner } from '../ui/ErrorBanner';

/** Lo que tapa la barra de audio: el final del texto no puede quedar debajo. */
const PLAYER_SPACE = 128;

/**
 * El lector a pantalla completa (fuera de las pestañas). Arriba sólo volver,
 * marcador y «Aa»; el texto ocupa la pantalla; el audio va en una barra fija
 * abajo; y la lectura se marca como leída al llegar al final del texto o de
 * su audio, sin botón.
 */
export function ReadingDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[]; pinyin?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const readingsApi = useRef(getData().readings);
  const speech = useSpeech();
  const submitting = useRef(false);
  const [reading, setReading] = useState<ReadingDetail | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<ReadingResult | null>(null);
  // pinyin=1: la lectura con ayuda que propone Hoy (P7) se abre con el pinyin visible.
  const [settings, updateSettings] = useReaderSettings(
    [params.pinyin].flat()[0] === '1' ? { pinyin: 'all' } : undefined,
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [progress, setProgress] = useState<ReadingProgress | null>(null);
  // La frase en la que está la barra de audio cuando no suena nada.
  const [cursor, setCursor] = useState(0);
  const progressSaveIndex = useRef<number | null>(null);
  const markingRead = useRef(false);
  const textBottom = useRef<number | null>(null);
  const textTop = useRef(0);
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  const viewportHeight = useRef(0);
  const sentenceBoxes = useRef<Record<number, { y: number; height: number }>>({});
  // El audio por frase: clips si la lectura los tiene, voz del dispositivo si no.
  const player = useSentencePlayer({
    sentences: reading?.sentences.map(sentence => sentence.zh) ?? [],
    clips: reading?.sentence_audio ?? [],
    recorded: reading ? reading.audio_kind !== 'tts' : false,
    rate: settings.rate,
    onSentence: index => {
      setCursor(index);
      saveSentenceProgress(index);
      if (reading && index === reading.sentences.length - 1) void markReadingRead();
    },
  });
  const activeSentenceIndex = player.activeIndex;

  // La frase que suena no se queda tapada por la barra de audio ni fuera de la
  // pantalla: el texto se desplaza para seguirla, como un karaoke.
  useEffect(() => {
    if (activeSentenceIndex === null) return;
    const box = sentenceBoxes.current[activeSentenceIndex];
    if (!box || viewportHeight.current === 0) return;
    const top = textTop.current + box.y;
    const visibleBottom = scrollY.current + viewportHeight.current - PLAYER_SPACE;
    if (top < scrollY.current || top + box.height > visibleBottom) {
      scrollRef.current?.scrollTo({ y: Math.max(0, top - tokens.spacing.xl * 2), animated: true });
    }
  }, [activeSentenceIndex]);

  async function load() {
    if (!id) {
      setError('No se encontró la lectura');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const detail = await readingsApi.current.getReading(id);
      setReading(detail);
      let loaded: ReadingProgress | null = null;
      if (typeof readingsApi.current.getReadingProgress === 'function') {
        loaded = await readingsApi.current.getReadingProgress(id);
      }
      setProgress(loaded);
      setCursor(loaded && !loaded.finished_at ? Math.min(loaded.last_sentence, detail.sentences.length - 1) : 0);
      setAnswers({});
      setResult(null);
      progressSaveIndex.current = null;
      markingRead.current = false;
      textBottom.current = null;
    } catch (caught) {
      setError(toUserMessage(caught));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [id]);

  useEffect(() => {
    player.stop();
    speech.stop();
    progressSaveIndex.current = null;

    return () => {
      player.stop();
      speech.stop();
    };
  }, [id]);

  function saveSentenceProgress(index: number) {
    const nextIndex = Math.max(progress?.last_sentence ?? 0, progressSaveIndex.current ?? 0, index);
    const updatedAt = new Date().toISOString();
    setProgress(current => current ? {
      ...current,
      last_sentence: Math.max(current.last_sentence, nextIndex),
      started_at: current.started_at ?? updatedAt,
      updated_at: updatedAt,
    } : current);
    if (!id || typeof readingsApi.current.saveReadingProgress !== 'function') return;
    if (progressSaveIndex.current === nextIndex) return;
    progressSaveIndex.current = nextIndex;
    void Promise.resolve(readingsApi.current.saveReadingProgress(id, nextIndex)).catch(caught => {
      setError(toUserMessage(caught));
    });
  }

  function playFrom(index: number) {
    if (!reading) return;
    setCursor(index);
    player.playFrom(index);
  }

  function step(delta: number) {
    if (!reading) return;
    const target = Math.min(Math.max(cursor + delta, 0), reading.sentences.length - 1);
    if (activeSentenceIndex !== null) playFrom(target);
    else setCursor(target);
  }

  async function changeBookmark() {
    if (!id || typeof readingsApi.current.toggleBookmark !== 'function') return;
    try {
      const next = await readingsApi.current.toggleBookmark(id);
      setProgress(current => ({ ...(current ?? {}), ...next } as ReadingProgress));
    } catch (caught) {
      setError(toUserMessage(caught));
    }
  }

  /** Al llegar al final: una sola vez y sin avisar, como pasar la última página. */
  async function markReadingRead() {
    if (!id || typeof readingsApi.current.markRead !== 'function') return;
    if (progress?.finished_at || markingRead.current) return;
    markingRead.current = true;
    try {
      setProgress(await readingsApi.current.markRead(id, { pinyinShown: settings.pinyin !== 'off' }));
    } catch (caught) {
      markingRead.current = false;
      setError(toUserMessage(caught));
    }
  }

  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, layoutMeasurement } = event.nativeEvent;
    scrollY.current = contentOffset.y;
    viewportHeight.current = layoutMeasurement.height;
    if (textBottom.current === null) return;
    if (contentOffset.y + layoutMeasurement.height >= textBottom.current + PLAYER_SPACE) {
      void markReadingRead();
    }
  }

  function onTextLayout(event: LayoutChangeEvent) {
    const { y, height } = event.nativeEvent.layout;
    textTop.current = y;
    textBottom.current = y + height;
  }

  async function submit() {
    if (!id || !reading || submitting.current || result || !allAnswered(reading, answers)) {
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);
    setError(null);
    try {
      const completion = await readingsApi.current.completeReading(id, answers);
      setResult(completion);
      await markReadingRead();
    } catch (caught) {
      setError(toUserMessage(caught));
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  }

  function goBack() {
    closeActivity(router, '/practice/readings');
  }

  const header = (
    <View style={[styles.header, { paddingTop: insets.top + tokens.spacing.xs, borderBottomColor: colors.border }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={goBack} style={styles.iconButton}>
        <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={colors.text} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M15 18l-6-6 6-6" />
        </Svg>
      </Pressable>
      <Text style={[styles.headerMeta, { color: colors.textMuted }]} numberOfLines={1}>
        {reading ? `HSK ${reading.hsk_level} · ${readingMinutes(reading)} min` : ''}
      </Text>
      <View style={styles.headerActions}>
        {reading && progress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={progress.bookmarked ? 'Quitar de marcadores' : 'Guardar en marcadores'}
            accessibilityState={{ selected: Boolean(progress.bookmarked) }}
            onPress={() => void changeBookmark()}
            style={styles.iconButton}
          >
            <Svg
              width={22}
              height={22}
              viewBox="0 0 24 24"
              fill={progress.bookmarked ? colors.vermilion : 'none'}
              stroke={progress.bookmarked ? colors.vermilion : colors.text}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <Path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
            </Svg>
          </Pressable>
        ) : null}
        {reading ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ajustes de lectura"
            onPress={() => setSettingsOpen(true)}
            style={[styles.aaButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.aaText, { color: colors.text }]}>Aa</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );

  if (loading) {
    return (
      <View style={[styles.root, { backgroundColor: colors.bg }]}>
        {header}
        <ActivityIndicator style={styles.loading} />
      </View>
    );
  }

  if (!reading) {
    return (
      <View style={[styles.root, { backgroundColor: colors.bg }]}>
        {header}
        <View style={styles.body}>{error ? <ErrorBanner message={error} onRetry={load} /> : null}</View>
      </View>
    );
  }

  const canSubmit = allAnswered(reading, answers) && !isSubmitting && !result;
  const resumeFrom = progress && !progress.finished_at && progress.last_sentence > 0 && activeSentenceIndex === null
    ? cursor
    : null;

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      {header}
      <ScrollView
        ref={scrollRef}
        testID="reading-scroll"
        onLayout={event => {
          viewportHeight.current = event.nativeEvent.layout.height;
        }}
        onScroll={onScroll}
        scrollEventThrottle={200}
        contentContainerStyle={[styles.body, { paddingBottom: PLAYER_SPACE + insets.bottom }]}
      >
        <View style={styles.titleBlock}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{reading.title}</Text>
          {reading.title_es ? (
            <Text style={[styles.subtitle, { color: colors.textMuted }]}>{reading.title_es}</Text>
          ) : null}
          <View style={styles.metaRow}>
            <Text style={[styles.meta, { color: colors.textMuted }]}>
              {FORMAT_LABELS[reading.format] ?? reading.format}
            </Text>
            {reading.audio_kind === 'human' ? null : (
              <Text style={[styles.meta, { color: colors.textMuted }]}>
                {reading.audio_kind === 'neural' ? 'Voz neuronal' : 'Voz sintética'}
              </Text>
            )}
            {progress?.finished_at ? (
              <Text style={[styles.meta, { color: colors.success }]}>Leída</Text>
            ) : null}
          </View>
        </View>

        <GrammarNote points={reading.grammar_points ?? []} />

        <View testID="reading-text" onLayout={onTextLayout}>
          <ReadingText
            sentences={reading.sentences}
            display={settings}
            readingId={reading.id}
            activeSentenceIndex={activeSentenceIndex}
            onPlaySentence={playFrom}
            onPlayOne={index => {
              setCursor(index);
              player.playOne(index);
            }}
            onSentenceRead={saveSentenceProgress}
            onSentenceLayout={(index, y, height) => {
              sentenceBoxes.current[index] = { y, height };
            }}
          />
        </View>

        {player.missingClip !== null ? (
          <Text style={[styles.meta, { color: colors.textMuted }]}>
            {`Falta el audio de la frase ${player.missingClip + 1}: conéctate para descargarlo.`}
          </Text>
        ) : null}

        {reading.questions.length > 0 ? (
          <Card>
            <ReadingQuestions
              questions={reading.questions}
              answers={answers}
              disabled={Boolean(result)}
              result={result}
              onAnswer={(questionId, optionId) =>
                setAnswers(current => ({ ...current, [questionId]: optionId }))
              }
            />
            <Button
              label={isSubmitting ? 'Enviando…' : 'Enviar respuestas'}
              onPress={submit}
              disabled={!canSubmit}
            />
          </Card>
        ) : null}

        {error ? <ErrorBanner message={error} /> : null}
      </ScrollView>

      <ReaderPlayerBar
        playing={activeSentenceIndex !== null}
        index={activeSentenceIndex ?? cursor}
        total={reading.sentences.length}
        rate={settings.rate}
        resumeFrom={resumeFrom}
        bottomInset={insets.bottom}
        onPlay={() => playFrom(cursor)}
        onPause={() => player.stop()}
        onPrev={() => step(-1)}
        onNext={() => step(1)}
        onCycleRate={() => updateSettings({ rate: nextRate(settings.rate) })}
      />

      <ReaderSettingsSheet
        visible={settingsOpen}
        settings={settings}
        onChange={updateSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </View>
  );
}

const FORMAT_LABELS: Record<string, string> = {
  short_text: 'Texto corto',
  story: 'Historia',
  dialogue: 'Diálogo',
};

/** Minutos de lectura aproximados: unos 120 caracteres por minuto para quien aprende. */
export function readingMinutes(reading: Pick<ReadingDetail, 'sentences'>): number {
  const chars = reading.sentences.reduce((sum, sentence) => sum + Array.from(sentence.zh).length, 0);
  return Math.max(1, Math.round(chars / 120));
}

function allAnswered(reading: ReadingDetail, answers: Record<string, string>) {
  return reading.questions.length > 0 && reading.questions.every(question => Boolean(answers[question.id]));
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  loading: { marginTop: tokens.spacing.xl },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: tokens.spacing.xs,
    paddingRight: tokens.spacing.md,
    paddingBottom: tokens.spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerMeta: { flex: 1, textAlign: 'center', fontSize: 13, fontWeight: '600' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: tokens.spacing.xs, minWidth: 44, justifyContent: 'flex-end' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  aaButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aaText: { fontSize: tokens.fontSize.md, fontWeight: '700' },
  body: { paddingHorizontal: tokens.spacing.lg, paddingTop: tokens.spacing.md, gap: tokens.spacing.md },
  titleBlock: { gap: 2 },
  title: { fontSize: tokens.fontSize.xl, fontWeight: '800' },
  subtitle: { fontSize: tokens.fontSize.md },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.spacing.sm, marginTop: tokens.spacing.xs },
  meta: { fontSize: tokens.fontSize.sm },
});
