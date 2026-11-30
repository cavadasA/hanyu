import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { toUserMessage, type ExerciseSession as ExerciseSessionData } from '@hanyu/data';
import { getData } from '../lib/data';
import { isPlanStepDone, planStepProgress } from '../today/planSteps';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ErrorBanner } from '../ui/ErrorBanner';
import { Screen } from '../ui/Screen';

/** «3 de la unidad y 2 de repaso», o null si todos son de la unidad. */
function composition(session: ExerciseSessionData): string | null {
  const fromUnit = session.exercises.filter((exercise) => (exercise.source ?? 'unit') === 'unit').length;
  const others = session.exercises.length - fromUnit;
  if (others === 0 || fromUnit === 0) return null;
  return `${fromUnit} de la unidad y ${others} de repaso`;
}

/**
 * La portada de Ejercicios en Práctica: qué unidad toca, cómo va el día y un
 * botón que abre la sesión a pantalla completa. No guarda ninguna sesión: al
 * volver a la pestaña se recarga, y nunca se queda en «Terminado».
 */
export function ExercisesScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ mistakes?: string | string[] }>();
  const mistakes = String([params.mistakes].flat()[0] ?? '');
  const [preview, setPreview] = useState<ExerciseSessionData | null>(null);
  const [today, setToday] = useState<{ completed: number; target: number; done: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    const data = getData();
    Promise.all([
      data.exercises.buildExerciseSession(null),
      data.today.getToday().catch(() => null),
    ])
      .then(([session, payload]) => {
        if (!alive) return;
        setPreview(session);
        const step = payload?.steps?.find((entry) => entry.kind === 'exercises');
        const progress = step ? planStepProgress(step) : null;
        setToday(step && progress ? { ...progress, done: isPlanStepDone(step) } : null);
      })
      .catch((caught) => {
        if (alive) setError(toUserMessage(caught));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  useFocusEffect(load);

  // El cuaderno de errores y los enlaces viejos con ?mistakes= van directos a la sesión.
  if (mistakes) return <Redirect href={{ pathname: '/exercises', params: { mistakes } }} />;

  const count = preview?.exercises.length ?? 0;
  const mix = preview ? composition(preview) : null;

  return (
    <Screen>
      <View>
        <Text style={[styles.eyebrow, { color: colors.textMuted }]}>Práctica</Text>
        <Text style={[styles.title, { color: colors.text }]}>Ejercicios</Text>
      </View>

      {error ? <ErrorBanner message={error} onRetry={load} /> : null}
      {loading && !preview ? <ActivityIndicator /> : null}

      {preview ? (
        <Card>
          <Text style={[styles.label, { color: colors.textMuted }]}>Unidad activa</Text>
          <Text style={[styles.unitTitle, { color: colors.text }]}>{preview.unit_title}</Text>
          {preview.unit_title_es ? (
            <Text style={[styles.meta, { color: colors.text }]}>{preview.unit_title_es}</Text>
          ) : null}
          {preview.review_fallback ? (
            <Text style={[styles.meta, { color: colors.textMuted }]}>
              {`Todavía no tiene ejercicios propios: repaso general de HSK ${preview.hsk_level}`}
            </Text>
          ) : null}
          <Text style={[styles.meta, { color: colors.textMuted }]}>
            {count === 0
              ? 'Todavía no hay ejercicios para esta unidad.'
              : `${count} ${count === 1 ? 'ejercicio' : 'ejercicios'}${mix ? `: ${mix}` : ''}`}
          </Text>
          {today ? (
            today.done ? (
              <View style={styles.doneRow}>
                <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                <Text style={[styles.doneText, { color: colors.success }]}>Ejercicios de hoy completados</Text>
              </View>
            ) : (
              <Text style={[styles.meta, { color: colors.textMuted }]}>
                {`Hoy llevas ${today.completed} de ${today.target}`}
              </Text>
            )
          ) : null}
          <View style={styles.action}>
            <Button
              label={today?.done ? 'Otra ronda' : 'Empezar'}
              onPress={() => router.push('/exercises')}
              disabled={count === 0}
            />
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  eyebrow: { fontSize: tokens.fontSize.sm, fontWeight: '700', textTransform: 'uppercase' },
  title: { fontSize: tokens.fontSize.xl, fontWeight: '800', marginTop: tokens.spacing.xs },
  label: { fontSize: tokens.fontSize.sm, fontWeight: '700', textTransform: 'uppercase' },
  unitTitle: { fontSize: tokens.fontSize.lg, fontWeight: '800', marginTop: tokens.spacing.xs },
  meta: { fontSize: tokens.fontSize.sm, marginTop: tokens.spacing.sm },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.spacing.xs, marginTop: tokens.spacing.sm },
  doneText: { fontSize: tokens.fontSize.sm, fontWeight: '700' },
  action: { marginTop: tokens.spacing.md },
});
