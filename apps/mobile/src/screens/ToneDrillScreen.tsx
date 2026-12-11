import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { toUserMessage } from '@hanyu/data';
import {
  buildToneSession,
  gradeTones,
  summarizeToneSession,
  TONES,
  type Tone,
  type ToneAnswer,
  type ToneItem,
  type ToneWord,
} from '@hanyu/domain';
import { useSpeech } from '../audio/useSpeech';
import { getData } from '../lib/data';
import { closeActivity } from '../navigation/leaveActivity';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { ErrorBanner } from '../ui/ErrorBanner';
import { recordToneRound, roundsText, type ToneHistory } from '../tones/toneHistory';

export const TONE_ROUND_SIZE = 10;

export const TONE_INFO: Record<Tone, { mark: string; ordinal: string; contour: string; tip: string }> = {
  1: {
    mark: 'ā',
    ordinal: '1.er tono',
    contour: 'alto y plano',
    tip: 'El 1.er tono se queda arriba y no se mueve, como una nota sostenida.',
  },
  2: {
    mark: 'á',
    ordinal: '2.º tono',
    contour: 'sube',
    tip: 'El 2.º tono sube, como cuando preguntas «¿qué?» con sorpresa.',
  },
  3: {
    mark: 'ǎ',
    ordinal: '3.er tono',
    contour: 'baja',
    tip: 'El 3.er tono baja hasta el fondo de la voz; hablando rápido casi nunca vuelve a subir.',
  },
  4: {
    mark: 'à',
    ordinal: '4.º tono',
    contour: 'cae',
    tip: 'El 4.º tono cae rápido y con fuerza, como una orden: «¡ya!».',
  },
};

/** 妈 麻 马 骂: la misma sílaba con los cuatro tonos, para oír la diferencia. */
const REFERENCE: readonly { tone: Tone; hanzi: string; pinyin: string }[] = [
  { tone: 1, hanzi: '妈', pinyin: 'mā' },
  { tone: 2, hanzi: '麻', pinyin: 'má' },
  { tone: 3, hanzi: '马', pinyin: 'mǎ' },
  { tone: 4, hanzi: '骂', pinyin: 'mà' },
];

const OFFERED_LEVELS = [1, 2, 3];

/** Tope de páginas de 50 por nivel (HSK 3 tiene unas 300 palabras nuevas). */
const MAX_PAGES = 12;

/** Todas las palabras del nivel actual y del anterior. */
async function loadToneWords(): Promise<ToneWord[]> {
  const data = getData();
  const settings = await data.settings.getSettings().catch(() => null);
  const raw = Number((settings as { current_level?: number } | null)?.current_level);
  const level = OFFERED_LEVELS.includes(raw) ? raw : 1;
  const levels = level > 1 ? [level, level - 1] : [level];
  // El servidor ordena por frecuencia de menor a mayor: las primeras páginas eran las
  // palabras menos frecuentes. Se carga el nivel entero (la ronda ya baraja).
  const pages = (
    await Promise.all(
      levels.map(async (hsk) => {
        const first = await data.words.getWords({ level: hsk as 1 | 2 | 3, page: 1, page_size: 50 });
        const count = Math.min(MAX_PAGES, Math.ceil((first.total ?? 0) / 50));
        const rest = await Promise.all(
          Array.from({ length: Math.max(0, count - 1) }, (_, index) =>
            data.words.getWords({ level: hsk as 1 | 2 | 3, page: index + 2, page_size: 50 }),
          ),
        );
        return [first, ...rest];
      }),
    )
  ).flat();
  return pages.flatMap((page) =>
    (page.items ?? []).map((word) => ({
      id: word.id,
      hanzi: word.hanzi,
      pinyin: word.pinyin,
      meaning: word.meaning_es || word.meaning_en || '',
    })),
  );
}

type Phase = 'loading' | 'error' | 'empty' | 'question' | 'feedback' | 'done';

/** `/tones?focus=3` abre directamente la ronda centrada en ese tono. */
function parseFocus(param: string | string[] | undefined): Tone | undefined {
  const tone = Number(Array.isArray(param) ? param[0] : param);
  return tone === 1 || tone === 2 || tone === 3 || tone === 4 ? tone : undefined;
}

export function ToneDrillScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const initialFocus = parseFocus(useLocalSearchParams<{ focus?: string }>().focus);
  const insets = useSafeAreaInsets();
  const { speak } = useSpeech();

  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState('');
  const [items, setItems] = useState<ToneItem[]>([]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<(Tone | null)[]>([]);
  const [answers, setAnswers] = useState<ToneAnswer[]>([]);
  const [history, setHistory] = useState<ToneHistory | null>(null);
  const [focus, setFocus] = useState<Tone | null>(null);

  const item = items[index];
  const scroll = useRef<ScrollView>(null);

  // Repetir las falladas no es otra ronda: esas palabras ya contaron en la suya.
  const [retry, setRetry] = useState(false);

  const begin = useCallback((session: ToneItem[], focus: Tone | null, isRetry = false) => {
    setRetry(isRetry);
    setItems(session);
    setIndex(0);
    setAnswers([]);
    setHistory(null);
    setFocus(focus);
    setPicked(session[0] ? session[0].tones.map(() => null) : []);
    setPhase(session.length ? 'question' : 'empty');
  }, []);

  // La última ronda pedida (con o sin foco): es la que repite «Reintentar» si falla la carga.
  const requested = useRef<Tone | undefined>(initialFocus);
  const start = useCallback(async (focus?: Tone) => {
    requested.current = focus;
    setPhase('loading');
    setError('');
    try {
      begin(buildToneSession(await loadToneWords(), { size: TONE_ROUND_SIZE, focus }), focus ?? null);
    } catch (caught) {
      setError(toUserMessage(caught));
      setPhase('error');
    }
  }, [begin]);

  useEffect(() => {
    void start(initialFocus);
  }, [start, initialFocus]);

  /** Las palabras de la ronda que no salieron del todo bien. */
  const missed = items.filter((it, i) => answers[i] && !gradeTones(it.tones, answers[i].given).correct);

  // Al corregir, la vista baja hasta la palabra y «Siguiente».
  useEffect(() => {
    if (phase === 'feedback') setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    if (phase === 'question') scroll.current?.scrollTo({ y: 0, animated: false });
  }, [phase, index]);

  // Cada palabra suena sola al aparecer: el ejercicio es oír, no leer.
  useEffect(() => {
    if (phase === 'question' && item) void speak(item.hanzi, 0.7);
  }, [phase, item, speak]);

  function close() {
    closeActivity(router, '/practice');
  }

  function pick(slot: number, tone: Tone) {
    setPicked((current) => current.map((value, i) => (i === slot ? tone : value)));
  }

  function check() {
    if (!item || picked.some((tone) => tone === null)) return;
    setAnswers((current) => [...current, { expected: item.tones, given: picked as Tone[] }]);
    setPhase('feedback');
  }

  function next() {
    const nextIndex = index + 1;
    if (nextIndex >= items.length) {
      setPhase('done');
      // Se guarda aquí, al pulsar, y no en un efecto: una ronda cuenta una sola vez.
      if (!retry) void recordToneRound(summarizeToneSession(answers).byTone).then(setHistory);
      return;
    }
    setIndex(nextIndex);
    setPicked(items[nextIndex].tones.map(() => null));
    setPhase('question');
  }

  const total = items.length;
  const answered = answers.length;
  const inRound = phase === 'question' || phase === 'feedback';
  const last = answers[answers.length - 1];
  const grade = phase === 'feedback' && item && last ? gradeTones(item.tones, last.given) : null;

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar el entrenador de tonos" hitSlop={12} onPress={close}>
          <Ionicons name="close" size={26} color={colors.textMuted} />
        </Pressable>
        {inRound ? (
          <>
            <View
              style={[styles.track, { backgroundColor: colors.border }]}
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: total, now: answered }}
            >
              <View
                style={[
                  styles.fill,
                  { backgroundColor: colors.vermilion, width: `${total ? Math.round((answered / total) * 100) : 0}%` },
                ]}
              />
            </View>
            <Text style={[styles.counter, { color: colors.textMuted }]}>{`${Math.min(index + 1, total)}/${total}`}</Text>
          </>
        ) : (
          <Text style={[styles.title, { color: colors.text }]}>Tonos</Text>
        )}
      </View>

      {phase === 'loading' ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.vermilion} />
          <Text style={[styles.muted, { color: colors.textMuted }]}>Preparando la ronda…</Text>
        </View>
      ) : null}

      {phase === 'error' ? (
        <View style={styles.body}>
          <ErrorBanner message={error} onRetry={() => void start(requested.current)} />
        </View>
      ) : null}

      {phase === 'empty' ? (
        <View style={styles.center}>
          <Text style={[styles.muted, { color: colors.textMuted }]}>No hay palabras para entrenar los tonos en tu nivel.</Text>
          <Button label="Volver" variant="outline" onPress={close} />
        </View>
      ) : null}

      {inRound && item ? (
        <ScrollView ref={scroll} contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + tokens.spacing.lg }]}>
          <Reference speak={speak} />

          {focus ? (
            <Text style={[styles.muted, { color: colors.vermilion }]}>{`Ronda del ${TONE_INFO[focus].ordinal}`}</Text>
          ) : null}
          <Text style={[styles.prompt, { color: colors.text }]}>
            {item.tones.length === 1 ? '¿Qué tono oyes?' : '¿Qué tonos oyes? Uno por sílaba.'}
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Escuchar otra vez"
            onPress={() => void speak(item.hanzi, 0.7)}
            style={[styles.listen, { backgroundColor: colors.vermilionSoft, borderColor: colors.vermilion }]}
          >
            <Ionicons name="volume-high" size={40} color={colors.vermilion} />
            <Text style={[styles.listenLabel, { color: colors.vermilion }]}>Otra vez</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Escuchar despacio"
            onPress={() => void speak(item.hanzi, 0.4)}
            hitSlop={8}
          >
            <Text style={[styles.slow, { color: colors.textMuted }]}>Más despacio</Text>
          </Pressable>

          {item.tones.map((expected, slot) => (
            <View key={slot} style={styles.slot}>
              {item.tones.length > 1 ? (
                <Text style={[styles.slotLabel, { color: colors.textMuted }]}>{`Sílaba ${slot + 1}`}</Text>
              ) : null}
              <View style={styles.toneRow}>
                {TONES.map((tone) => {
                  const selected = picked[slot] === tone;
                  const reveal = phase === 'feedback';
                  const isAnswer = reveal && tone === expected;
                  const isWrongPick = reveal && selected && tone !== expected;
                  const borderColor = isAnswer
                    ? colors.success
                    : isWrongPick
                      ? colors.vermilion
                      : selected
                        ? colors.text
                        : colors.border;
                  const backgroundColor = isAnswer
                    ? colors.successSoft
                    : isWrongPick
                      ? colors.vermilionSoft
                      : selected
                        ? colors.surface
                        : colors.bg;
                  return (
                    <Pressable
                      key={tone}
                      accessibilityRole="button"
                      accessibilityLabel={`${TONE_INFO[tone].ordinal}, ${TONE_INFO[tone].contour}${item.tones.length > 1 ? `, sílaba ${slot + 1}` : ''}`}
                      accessibilityState={{ selected, disabled: reveal }}
                      disabled={reveal}
                      onPress={() => pick(slot, tone)}
                      style={[styles.tone, { borderColor, backgroundColor, borderWidth: selected || isAnswer ? 2 : 1 }]}
                    >
                      <Text style={[styles.toneMark, { color: colors.text }]}>{TONE_INFO[tone].mark}</Text>
                      <Text style={[styles.toneHint, { color: colors.textMuted }]}>{TONE_INFO[tone].contour}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}

          {phase === 'question' ? (
            <Button
              label="Comprobar"
              onPress={check}
              disabled={picked.some((tone) => tone === null)}
            />
          ) : null}

          {phase === 'feedback' && grade ? (
            <View
              style={[
                styles.feedback,
                {
                  backgroundColor: grade.correct ? colors.successSoft : colors.vermilionSoft,
                  borderColor: grade.correct ? colors.success : colors.vermilion,
                },
              ]}
            >
              <Text style={[styles.verdict, { color: grade.correct ? colors.success : colors.vermilion }]}>
                {grade.correct ? '¡Bien!' : `Era ${item.tones.map((tone) => TONE_INFO[tone].ordinal).join(' + ')}`}
              </Text>
              <Text style={[styles.hanzi, { color: colors.text }]}>{item.hanzi}</Text>
              <Text style={[styles.pinyin, { color: colors.text }]}>{item.pinyin}</Text>
              {item.meaning ? <Text style={[styles.muted, { color: colors.textMuted }]}>{item.meaning}</Text> : null}
              <Button label={index + 1 >= total ? 'Ver resultado' : 'Siguiente'} onPress={next} />
            </View>
          ) : null}
        </ScrollView>
      ) : null}

      {phase === 'done' ? (
        <ToneSummaryView
          answers={answers}
          history={history}
          missed={missed.length}
          onRetry={() => begin(missed, null, true)}
          onAgain={() => void start()}
          onFocus={(tone) => void start(tone)}
          onClose={close}
        />
      ) : null}
    </View>
  );
}

function Reference({ speak }: { speak: (text: string, rate?: number) => Promise<void> | void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.reference}>
      {REFERENCE.map((entry) => (
        <Pressable
          key={entry.tone}
          accessibilityRole="button"
          accessibilityLabel={`Escuchar ${entry.pinyin}, ${TONE_INFO[entry.tone].ordinal}`}
          onPress={() => void speak(entry.hanzi, 0.6)}
          style={[styles.referenceChip, { borderColor: colors.border, backgroundColor: colors.surface }]}
        >
          <Text style={[styles.referenceText, { color: colors.text }]}>{entry.pinyin}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** «1.er 92 % · 3.er 61 %»: el acumulado de los tonos que han salido. */
export function historyLine(history: ToneHistory): string {
  return TONES.filter((tone) => history.rate[tone] !== undefined)
    .map((tone) => `${TONE_INFO[tone].ordinal.replace(' tono', '')} ${history.rate[tone]} %`)
    .join(' · ');
}

function ToneSummaryView({
  answers,
  history,
  missed,
  onRetry,
  onAgain,
  onFocus,
  onClose,
}: {
  answers: ToneAnswer[];
  history: ToneHistory | null;
  missed: number;
  onRetry: () => void;
  onAgain: () => void;
  onFocus: (tone: Tone) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const summary = summarizeToneSession(answers);
  const top = summary.confusions[0];
  const weakest = summary.weakest;

  return (
    <ScrollView contentContainerStyle={[styles.body, { paddingBottom: tokens.spacing.xxl }]}>
      <Text style={[styles.score, { color: colors.text }]}>{`${summary.correct} de ${summary.total}`}</Text>
      <Text style={[styles.muted, { color: colors.textMuted }]}>palabras con todos los tonos bien</Text>

      <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        {TONES.map((tone) => {
          const { right, total } = summary.byTone[tone];
          const width = total ? Math.round((right / total) * 100) : 0;
          return (
            <View key={tone} style={styles.barRow} accessibilityLabel={`${TONE_INFO[tone].ordinal}: ${right} de ${total}`}>
              <Text style={[styles.barLabel, { color: colors.text }]}>{TONE_INFO[tone].ordinal}</Text>
              <View style={[styles.barTrack, { backgroundColor: colors.border }]}>
                <View
                  style={[
                    styles.fill,
                    { width: `${width}%`, backgroundColor: width === 100 ? colors.success : colors.vermilion },
                  ]}
                />
              </View>
              <Text style={[styles.barValue, { color: colors.textMuted }]}>{total ? `${right}/${total}` : '—'}</Text>
            </View>
          );
        })}
      </View>

      {top ? (
        <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Lo que más confundes</Text>
          <Text style={[styles.cardText, { color: colors.text }]}>
            {`Suena el ${TONE_INFO[top.heard].ordinal} y eliges el ${TONE_INFO[top.chose].ordinal}`}
            {top.count > 1 ? ` (${top.count} veces).` : '.'}
          </Text>
          {summary.weakest ? (
            <Text style={[styles.cardText, { color: colors.textMuted }]}>{TONE_INFO[summary.weakest].tip}</Text>
          ) : null}
        </View>
      ) : (
        <Text style={[styles.cardText, { color: colors.success }]}>Ningún tono confundido en esta ronda.</Text>
      )}

      {history && history.rounds > 1 ? (
        <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{roundsText(history.rounds, 'En')}</Text>
          <Text style={[styles.cardText, { color: colors.text }]}>{historyLine(history)}</Text>
        </View>
      ) : null}

      {missed > 0 ? (
        <Button
          label={missed === 1 ? 'Repetir la que fallaste' : `Repetir las ${missed} que fallaste`}
          onPress={onRetry}
        />
      ) : null}
      {weakest ? (
        <>
          <Button label={`Entrenar el ${TONE_INFO[weakest].ordinal}`} variant="outline" onPress={() => onFocus(weakest)} />
          <Button label="Otra ronda" variant="outline" onPress={onAgain} />
        </>
      ) : (
        <Button label="Otra ronda" onPress={onAgain} />
      )}
      <Button label="Terminar" variant="outline" onPress={onClose} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.md,
    paddingHorizontal: tokens.spacing.lg,
    paddingVertical: tokens.spacing.md,
  },
  title: { fontSize: tokens.fontSize.lg, fontWeight: '700' },
  track: { flex: 1, height: 8, borderRadius: tokens.radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: tokens.radius.pill },
  counter: { fontSize: tokens.fontSize.sm, fontWeight: '700', minWidth: 40, textAlign: 'right' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: tokens.spacing.md, padding: tokens.spacing.lg },
  muted: { fontSize: tokens.fontSize.sm, textAlign: 'center' },
  body: { padding: tokens.spacing.lg, gap: tokens.spacing.md },
  reference: { flexDirection: 'row', justifyContent: 'center', gap: tokens.spacing.sm },
  referenceChip: {
    borderWidth: 1,
    borderRadius: tokens.radius.pill,
    paddingHorizontal: tokens.spacing.md,
    paddingVertical: tokens.spacing.xs,
  },
  referenceText: { fontSize: tokens.fontSize.md },
  prompt: { fontSize: tokens.fontSize.lg, fontWeight: '700', textAlign: 'center', marginTop: tokens.spacing.sm },
  listen: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.spacing.xs,
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2,
  },
  listenLabel: { fontSize: tokens.fontSize.xs, fontWeight: '700' },
  slow: { fontSize: tokens.fontSize.sm, textAlign: 'center', textDecorationLine: 'underline' },
  slot: { gap: tokens.spacing.xs },
  slotLabel: { fontSize: tokens.fontSize.xs, fontWeight: '700', textTransform: 'uppercase' },
  toneRow: { flexDirection: 'row', gap: tokens.spacing.sm },
  tone: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: tokens.spacing.md,
    borderRadius: tokens.radius.md,
  },
  toneMark: { fontSize: tokens.fontSize.xl, fontWeight: '600' },
  toneHint: { fontSize: tokens.fontSize.xs },
  feedback: { borderWidth: 1, borderRadius: tokens.radius.lg, padding: tokens.spacing.lg, gap: tokens.spacing.sm, alignItems: 'center' },
  verdict: { fontSize: tokens.fontSize.lg, fontWeight: '700' },
  hanzi: { fontSize: tokens.fontSize.hanzi },
  pinyin: { fontSize: tokens.fontSize.lg },
  score: { fontSize: 48, fontWeight: '800', textAlign: 'center', marginTop: tokens.spacing.lg },
  card: { borderWidth: 1, borderRadius: tokens.radius.lg, padding: tokens.spacing.lg, gap: tokens.spacing.sm },
  cardTitle: { fontSize: tokens.fontSize.md, fontWeight: '700' },
  cardText: { fontSize: tokens.fontSize.md, lineHeight: 22 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.spacing.sm },
  barLabel: { width: 72, fontSize: tokens.fontSize.sm },
  barTrack: { flex: 1, height: 8, borderRadius: tokens.radius.pill, overflow: 'hidden' },
  barValue: { width: 40, textAlign: 'right', fontSize: tokens.fontSize.sm },
});
