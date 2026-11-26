import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { toUserMessage } from '@hanyu/data';
import { getData } from '../lib/data';
import { useSession } from '../session/SessionProvider';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { CalendarPicker } from '../ui/CalendarPicker';
import { Card } from '../ui/Card';
import { ErrorBanner } from '../ui/ErrorBanner';
import { DiagnosticStep, TARGET_LEVELS, type DiagnosticAnswer } from './DiagnosticStep';

type Step = 'welcome' | 'start' | 'diagnostic-intro' | 'diagnostic';
type Level = 'zero' | 'some' | 'hsk1';

const LEVELS: { key: Level; label: string; hint: string }[] = [
  { key: 'zero', label: 'Empiezo de cero', hint: 'Empezarás por las palabras de HSK 1.' },
  { key: 'some', label: 'Algo de HSK 1', hint: 'Un diagnóstico de un minuto quita lo que ya sabes.' },
  { key: 'hsk1', label: 'Ya sé HSK 1', hint: 'Un diagnóstico de un minuto quita lo que ya sabes.' },
];

const HOW_IT_WORKS = [
  'Cada día, Hoy te dice qué toca: palabras nuevas, repasos, ejercicios y lecturas.',
  'Los repasos llegan justo antes de que olvides cada palabra.',
  'Cuando quieras, un simulacro del examen te dice dónde estás.',
];

/**
 * Tres pasos al registrarse (P1 de la auditoría UX): bienvenida, punto de
 * partida (nivel y fecha del examen) y diagnóstico opcional. Al terminar crea
 * el plan de HSK 1 + 2, así que Hoy tiene palabras nuevas desde el primer
 * minuto.
 */
export function OnboardingFlow({ today }: { today?: Date }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { markOnboarded } = useSession();
  const [step, setStep] = useState<Step>('welcome');
  const [level, setLevel] = useState<Level | null>(null);
  const [examDate, setExamDate] = useState<string | null>(null);
  const [noDate, setNoDate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const finishing = useRef(false);

  const stepNumber = step === 'welcome' ? 1 : step === 'start' ? 2 : 3;
  const canContinue = level !== null && (noDate || examDate !== null);
  const suggestDiagnostic = level !== null && level !== 'zero';

  async function finish(results: DiagnosticAnswer[]) {
    if (finishing.current) return;
    finishing.current = true;
    setBusy(true);
    setError('');
    try {
      await getData().flashcards.createStudyPlan(TARGET_LEVELS);
      if (results.length > 0) {
        await getData().flashcards.submitDiagnostic(results);
      }
      await getData().settings.updateSettings({
        exam_date: noDate ? null : examDate,
        onboarding_completed: true,
      });
      await markOnboarded();
      router.replace('/today');
    } catch (caught) {
      setError(toUserMessage(caught));
      finishing.current = false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.stepRow}>
        <Text style={[styles.stepLabel, { color: colors.textMuted }]}>{`Paso ${stepNumber} de 3`}</Text>
        {step !== 'welcome' && !busy ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setStep(step === 'start' ? 'welcome' : step === 'diagnostic-intro' ? 'start' : 'diagnostic-intro')}
          >
            <Text style={[styles.back, { color: colors.vermilion }]}>Atrás</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <ErrorBanner message={error} onRetry={() => void finish([])} /> : null}

      {step === 'welcome' ? (
        <>
          <Text style={[styles.title, { color: colors.text }]}>Así vas a preparar el HSK 2</Text>
          {HOW_IT_WORKS.map((line) => (
            <Text key={line} style={[styles.body, { color: colors.text }]}>{`·  ${line}`}</Text>
          ))}
          <Button label="Continuar" onPress={() => setStep('start')} />
        </>
      ) : null}

      {step === 'start' ? (
        <>
          <Text style={[styles.title, { color: colors.text }]}>¿Cuánto chino sabes ya?</Text>
          <View style={styles.options}>
            {LEVELS.map((option) => {
              const selected = level === option.key;
              return (
                <Pressable
                  key={option.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setLevel(option.key)}
                  style={[
                    styles.option,
                    { borderColor: selected ? colors.vermilion : colors.border, backgroundColor: colors.surface },
                  ]}
                >
                  <Text style={[styles.optionLabel, { color: colors.text }]}>{option.label}</Text>
                  <Text style={[styles.optionHint, { color: colors.textMuted }]}>{option.hint}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.title, { color: colors.text }]}>¿Cuándo es tu examen?</Text>
          <Card>
            <CalendarPicker
              value={noDate ? null : examDate}
              onChange={(date) => {
                setExamDate(date);
                setNoDate(false);
              }}
              today={today}
            />
          </Card>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: noDate }}
            onPress={() => {
              setNoDate(true);
              setExamDate(null);
            }}
            style={[
              styles.option,
              { borderColor: noDate ? colors.vermilion : colors.border, backgroundColor: colors.surface },
            ]}
          >
            <Text style={[styles.optionLabel, { color: colors.text }]}>Aún no tengo fecha</Text>
            <Text style={[styles.optionHint, { color: colors.textMuted }]}>Puedes ponerla luego en Tú.</Text>
          </Pressable>

          <Button label="Continuar" disabled={!canContinue} onPress={() => canContinue && setStep('diagnostic-intro')} />
        </>
      ) : null}

      {step === 'diagnostic-intro' ? (
        <>
          <Text style={[styles.title, { color: colors.text }]}>Ajustemos el plan a lo que ya sabes</Text>
          <Text style={[styles.body, { color: colors.text }]}>
            Te enseñamos 12 palabras de HSK 1 y 2. Las que ya reconozcas no te llegarán como nuevas. Lleva un
            minuto, y puedes saltarlo.
          </Text>
          {suggestDiagnostic ? (
            <>
              <Button label="Hacer el diagnóstico" onPress={() => setStep('diagnostic')} disabled={busy} />
              <Button label="Empezar sin diagnóstico" variant="outline" onPress={() => void finish([])} disabled={busy} />
            </>
          ) : (
            <>
              <Button label="Empezar a estudiar" onPress={() => void finish([])} disabled={busy} />
              <Button label="Hacer el diagnóstico" variant="outline" onPress={() => setStep('diagnostic')} disabled={busy} />
            </>
          )}
        </>
      ) : null}

      {step === 'diagnostic' ? <DiagnosticStep onDone={(results) => void finish(results)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: tokens.spacing.md },
  stepRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  back: { fontSize: tokens.fontSize.md, fontWeight: '700' },
  stepLabel: { fontSize: tokens.fontSize.sm, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  title: { fontSize: tokens.fontSize.xl, fontWeight: '800' },
  body: { fontSize: tokens.fontSize.md, lineHeight: 22 },
  options: { gap: tokens.spacing.sm },
  option: { borderWidth: 1.5, borderRadius: tokens.radius.md, padding: tokens.spacing.md, gap: 2 },
  optionLabel: { fontSize: tokens.fontSize.md, fontWeight: '700' },
  optionHint: { fontSize: tokens.fontSize.sm },
});
