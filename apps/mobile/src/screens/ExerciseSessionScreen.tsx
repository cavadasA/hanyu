import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { PlanStep } from '@hanyu/data';
import { diagnose, emptyAnswer } from '@hanyu/domain';
import { ExerciseRenderer } from '../exercises/ExerciseRenderer';
import { useExerciseSession, type ExerciseSession } from '../exercises/useExerciseSession';
import { getData } from '../lib/data';
import { closeActivity, goToToday } from '../navigation/leaveActivity';
import { useConfirmLeave } from '../navigation/useConfirmLeave';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { ErrorBanner } from '../ui/ErrorBanner';
import { isPlanStepDone, nextPendingStep, openPlanStep, STEP_LABELS } from '../today/planSteps';

/** Ids de palabra de `?mistakes=1,2,3` (cuaderno de errores o «Repasar los fallos»). */
function parseWordIds(value: string | string[] | undefined): number[] {
  return String([value].flat()[0] ?? '')
    .split(',')
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0);
}

/**
 * La sesión de ejercicios a pantalla completa, fuera de las pestañas: empieza
 * sin portada, enseña la corrección en un panel abajo y acaba con lo que toca
 * después. Cada vez que se abre es una sesión nueva (antes la pestaña guardaba
 * la pantalla «Terminado» y volver no ofrecía nada).
 */
export function ExerciseSessionScreen() {
  const params = useLocalSearchParams<{ mistakes?: string | string[] }>();
  const mistakesKey = String([params.mistakes].flat()[0] ?? '');
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const session = useExerciseSession();
  const { load } = session;

  const start = useCallback(() => {
    void load(parseWordIds(mistakesKey), { autoStart: true });
  }, [load, mistakesKey]);

  useEffect(start, [start]);

  // Vuelve a donde se estaba (Hoy, la portada de Ejercicios, el cuaderno de errores).
  function close() {
    closeActivity(router, '/practice/exercises');
  }

  const total = session.exercises.length;
  const answered = session.index + (session.result ? 1 : 0);
  const inSession = session.status === 'answering' || session.status === 'checking' || session.status === 'checked';
  // La ronda no se guarda: salir con algo respondido o escrito la pierde, así que se
  // pregunta (con la ✕, el gesto o Atrás). Sin nada hecho, se sale al momento.
  const draftTouched = session.exercise
    ? JSON.stringify(session.draft) !== JSON.stringify(emptyAnswer(session.exercise.type))
    : false;
  useConfirmLeave(inSession && (answered > 0 || draftTouched), (leave) =>
    Alert.alert('¿Salir de los ejercicios?', 'Esta ronda no se guarda: si sales, tendrás que empezar otra.', [
      { text: 'Seguir con la ronda', style: 'cancel' },
      { text: 'Salir', style: 'destructive', onPress: leave },
    ]),
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar los ejercicios" hitSlop={12} onPress={close}>
          <Ionicons name="close" size={26} color={colors.textMuted} />
        </Pressable>
        {inSession ? (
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
            <Text style={[styles.counter, { color: colors.textMuted }]}>{session.progress}</Text>
          </>
        ) : null}
      </View>

      {session.error ? <ErrorBanner message={session.error} onRetry={inSession ? undefined : start} /> : null}

      {session.status === 'loading' || session.status === 'idle' ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.vermilion} />
          <Text style={[styles.muted, { color: colors.textMuted }]}>Preparando tus ejercicios…</Text>
        </View>
      ) : null}

      {session.status === 'ready' && total === 0 ? (
        <View style={styles.center}>
          <Text style={[styles.title, { color: colors.text }]}>Todavía no hay ejercicios aquí</Text>
          <Button label="Volver" variant="outline" onPress={close} />
        </View>
      ) : null}

      {inSession && session.exercise ? (
        <>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {session.exercise.source && session.exercise.source !== 'unit' ? (
              <Text style={[styles.source, { color: colors.textMuted }]}>{SOURCE_LABELS[session.exercise.source]}</Text>
            ) : null}
            <ExerciseRenderer
              exercise={session.exercise}
              value={session.draft}
              disabled={session.status !== 'answering'}
              revealed={Boolean(session.result)}
              onChange={session.setDraft}
              onHintUsed={session.markHintUsed}
            />
          </ScrollView>
          <Feedback session={session} bottomInset={insets.bottom} />
        </>
      ) : null}

      {session.status === 'complete' && session.summary ? (
        <Summary
          session={session}
          onAgain={start}
          onReviewMistakes={(ids) => router.replace({ pathname: '/exercises', params: { mistakes: ids.join(',') } })}
          onGoToday={() => goToToday(router)}
          bottomInset={insets.bottom}
        />
      ) : null}
    </View>
  );
}

const SOURCE_LABELS: Record<string, string> = {
  mistake: 'Repaso de una palabra que fallaste',
  level: 'Repaso de otra unidad de tu nivel',
  review: 'Repaso de un nivel anterior',
};

/** Abajo: «Comprobar» y, una vez corregido, el resultado con «Continuar». */
function Feedback({ session, bottomInset }: { session: ExerciseSession; bottomInset: number }) {
  const { colors } = useTheme();
  const result = session.result;
  const isLast = session.index === session.exercises.length - 1;
  const padding = { paddingBottom: bottomInset + tokens.spacing.md };

  if (!result) {
    return (
      <View style={[styles.footer, padding, { borderTopColor: colors.border }]}>
        <Button
          label={session.status === 'checking' ? 'Comprobando…' : 'Comprobar'}
          onPress={session.check}
          disabled={!session.complete || session.status !== 'answering' || session.hintPending}
        />
      </View>
    );
  }

  const ok = result.correct;
  // Bien, pero con pista: no es un fallo, así que ni rojo ni ✕.
  const helped = !ok && result.hint_used === true && result.answer_correct === true;
  const title = helped ? 'Correcto con ayuda' : ok ? '¡Correcto!' : 'No del todo';
  const tone = ok ? colors.success : helped ? colors.gold : colors.vermilion;
  const background = ok ? colors.successSoft : helped ? colors.surface : colors.vermilionSoft;

  return (
    <View
      style={[styles.footer, styles.feedback, padding, { backgroundColor: background }]}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.feedbackTitle}>
        <Ionicons name={ok || helped ? 'checkmark-circle' : 'close-circle'} size={24} color={tone} />
        <Text style={[styles.feedbackText, { color: tone }]}>{title}</Text>
      </View>
      {result.explanation ? <Text style={[styles.explanation, { color: colors.text }]}>{result.explanation}</Text> : null}
      {!ok && !result.answer_correct ? (
        <Text style={[styles.explanation, { color: colors.text }]}>{diagnose(result.detail)}</Text>
      ) : null}
      <Button label={isLast ? 'Ver el resultado' : 'Continuar'} onPress={session.next} />
    </View>
  );
}

/**
 * El final: cuántas, si el bloque de Hoy está hecho y lo siguiente. Nunca un
 * callejón sin salida, y el simulacro no se ofrece aquí: es otra cosa.
 */
function Summary({
  session,
  onAgain,
  onReviewMistakes,
  onGoToday,
  bottomInset,
}: {
  session: ExerciseSession;
  onAgain(): void;
  onReviewMistakes(wordIds: number[]): void;
  onGoToday(): void;
  bottomInset: number;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const summary = session.summary!;
  // El plan de Hoy, ya con esta sesión contada: dice si el bloque está hecho
  // y qué toca después.
  const [today, setToday] = useState<{ steps: PlanStep[]; level: number | null } | null>(null);

  useEffect(() => {
    let alive = true;
    getData().today.getToday()
      .then((payload) => {
        if (alive) setToday({ steps: Array.isArray(payload.steps) ? payload.steps : [], level: payload.profile.current_level });
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const steps = today?.steps ?? [];
  const exercisesStep = steps.find((step) => step.kind === 'exercises');
  const blockDone = exercisesStep ? isPlanStepDone(exercisesStep) : false;
  const next = nextPendingStep(steps, ['exercises']);
  const failed = summary.failedWordIds;
  const allRight = summary.correct === summary.total;

  return (
    <ScrollView contentContainerStyle={[styles.summary, { paddingBottom: bottomInset + tokens.spacing.xl }]}>
      <View style={[styles.badge, { backgroundColor: allRight ? colors.success : colors.vermilion }]}>
        <Ionicons name={allRight ? 'trophy' : 'checkmark'} size={34} color={colors.onAccent} />
      </View>
      <Text style={[styles.title, { color: colors.text }]}>{allRight ? '¡Todo bien!' : 'Ejercicios hechos'}</Text>
      <Text style={[styles.score, { color: colors.text }]}>
        {`${summary.correct} de ${summary.total} ${summary.correct === 1 ? 'correcto' : 'correctos'}`}
      </Text>
      {blockDone ? (
        <View style={[styles.pill, { backgroundColor: colors.successSoft }]}>
          <Ionicons name="checkmark-circle" size={16} color={colors.success} />
          <Text style={[styles.pillText, { color: colors.success }]}>Ejercicios de hoy completados</Text>
        </View>
      ) : null}

      <View style={styles.actions}>
        {next ? (
          <Button
            label={`Seguir con: ${STEP_LABELS[next.kind]}`}
            onPress={() => openPlanStep(next, router, today?.level, { fromActivity: true })}
          />
        ) : (
          <Button label="Volver a Hoy" onPress={onGoToday} />
        )}
        {failed.length > 0 ? (
          <Button
            label={`Repasar ${failed.length === 1 ? 'el fallo' : `los ${failed.length} fallos`}`}
            variant="outline"
            onPress={() => onReviewMistakes(failed)}
          />
        ) : null}
        <Button label="Otra ronda" variant="outline" onPress={onAgain} />
        {next ? <Button label="Volver a Hoy" variant="secondary" onPress={onGoToday} /> : null}
      </View>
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
  track: { flex: 1, height: 8, borderRadius: tokens.radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: tokens.radius.pill },
  counter: { fontSize: tokens.fontSize.sm, fontWeight: '700', minWidth: 32, textAlign: 'right' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: tokens.spacing.md, padding: tokens.spacing.lg },
  muted: { fontSize: tokens.fontSize.sm },
  body: { padding: tokens.spacing.lg, gap: tokens.spacing.md },
  source: { fontSize: tokens.fontSize.xs, fontWeight: '600' },
  footer: {
    paddingHorizontal: tokens.spacing.lg,
    paddingTop: tokens.spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: tokens.spacing.sm,
  },
  feedback: { borderTopWidth: 0, borderTopLeftRadius: tokens.radius.lg, borderTopRightRadius: tokens.radius.lg },
  feedbackTitle: { flexDirection: 'row', alignItems: 'center', gap: tokens.spacing.sm },
  feedbackText: { fontSize: tokens.fontSize.lg, fontWeight: '800' },
  explanation: { fontSize: tokens.fontSize.sm, lineHeight: 20 },
  summary: { padding: tokens.spacing.lg, alignItems: 'center', gap: tokens.spacing.md, flexGrow: 1, justifyContent: 'center' },
  badge: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: tokens.fontSize.xl, fontWeight: '800', textAlign: 'center' },
  score: { fontSize: tokens.fontSize.md },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.xs,
    paddingVertical: tokens.spacing.xs,
    paddingHorizontal: tokens.spacing.md,
    borderRadius: tokens.radius.pill,
  },
  pillText: { fontSize: tokens.fontSize.sm, fontWeight: '700' },
  actions: { alignSelf: 'stretch', gap: tokens.spacing.sm, marginTop: tokens.spacing.md },
});
