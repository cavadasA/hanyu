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
import { DiagnosticStep, type DiagnosticAnswer } from './DiagnosticStep';
import { OFFERED_LEVELS, placeFromDiagnostic, type OfferedLevel } from './placement';

type Step = 'welcome' | 'start' | 'diagnostic' | 'goal' | 'done';
type Start = 'zero' | 'some' | 'pick';
type Goal = 'learn' | 'exam';

const STARTS: { key: Start; label: string; hint: string }[] = [
  { key: 'zero', label: 'Empiezo de cero', hint: 'Empezarás por HSK 1, desde la primera palabra.' },
  { key: 'some', label: 'Ya sé algo', hint: 'Un diagnóstico de un minuto te ubica entre HSK 1 y HSK 3 y quita lo que ya sabes.' },
  { key: 'pick', label: 'Elijo mi nivel', hint: 'Si ya sabes en qué nivel HSK estás.' },
];

const GOALS: { key: Goal; label: string; hint: string }[] = [
  { key: 'learn', label: 'Para aprender', hint: 'Un plan diario a tu ritmo, sin nada del examen.' },
  { key: 'exam', label: 'Para un examen HSK', hint: 'Con simulacros y, si tienes fecha, un plan hacia ella.' },
];

const HOW_IT_WORKS = [
  'Empiezas donde estás: de cero o desde tu nivel HSK.',
  'Cada día, Hoy te dice qué toca: palabras nuevas, repasos, ejercicios y lecturas.',
  'Los repasos llegan justo antes de que olvides cada palabra.',
  'Si preparas un examen, tienes simulacros con el formato oficial.',
];

const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

/** «17 de diciembre de 2026» a partir de «2026-12-17». */
function spanishDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  return `${day} de ${MONTHS[month - 1]} de ${year}`;
}

const STEP_NUMBER: Record<Step, number> = { welcome: 1, start: 2, diagnostic: 2, goal: 3, done: 4 };
const PREVIOUS: Partial<Record<Step, Step>> = { start: 'welcome', diagnostic: 'start', goal: 'start' };

/**
 * Cuatro pasos al registrarse (Plan 15, sobre el P1 de la auditoría UX):
 * bienvenida, desde dónde empiezas (de cero, diagnóstico o nivel elegido),
 * para qué (aprender, o un examen HSK con fecha opcional) y el plan creado.
 * Crea sólo el mazo del nivel actual, así que Hoy tiene palabras nuevas desde
 * el primer minuto.
 */
export function OnboardingFlow({ today }: { today?: Date }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { markOnboarded } = useSession();
  const [step, setStep] = useState<Step>('welcome');
  const [start, setStart] = useState<Start | null>(null);
  const [pickedLevel, setPickedLevel] = useState<OfferedLevel | null>(null);
  const [placedLevel, setPlacedLevel] = useState<OfferedLevel>(1);
  const [answers, setAnswers] = useState<DiagnosticAnswer[]>([]);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [examLevel, setExamLevel] = useState<OfferedLevel | null>(null);
  const [examDate, setExamDate] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const creating = useRef(false);

  const level: OfferedLevel = start === 'pick' ? pickedLevel ?? 1 : start === 'some' ? placedLevel : 1;
  const canStart = start !== null && (start !== 'pick' || pickedLevel !== null);
  const chosenExamLevel = examLevel ?? level;

  function continueFromStart() {
    if (!canStart) return;
    setStep(start === 'some' ? 'diagnostic' : 'goal');
  }

  function finishDiagnostic(results: DiagnosticAnswer[], words: { id: number; hsk_level: number }[]) {
    const levels = new Map(words.map((word) => [word.id, word.hsk_level]));
    setAnswers(results);
    setPlacedLevel(placeFromDiagnostic(results, (id) => levels.get(id)));
    setStep('goal');
  }

  async function createPlan() {
    if (goal === null || creating.current) return;
    creating.current = true;
    setBusy(true);
    setError('');
    try {
      await getData().flashcards.createStudyPlan([level]);
      if (start === 'some' && answers.length > 0) {
        await getData().flashcards.submitDiagnostic(answers);
      }
      // Quien empieza en HSK 2 o 3 sabe los niveles de abajo: no se le enseñan
      // ni cuentan como nuevos, y sí cuentan en lecturas y examen.
      if (level > 1) {
        await getData().flashcards.markLowerLevelsKnown(level);
      }
      await getData().settings.updateSettings({
        current_level: level,
        goal,
        exam_level: goal === 'exam' ? chosenExamLevel : null,
        exam_date: goal === 'exam' ? examDate : null,
        onboarding_completed: true,
      });
      setStep('done');
    } catch (caught) {
      setError(toUserMessage(caught));
      creating.current = false;
    } finally {
      setBusy(false);
    }
  }

  async function begin() {
    await markOnboarded();
    router.replace('/today');
  }

  function option<T extends string>(
    key: T,
    label: string,
    hint: string,
    selected: boolean,
    onPress: (key: T) => void,
  ) {
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onPress={() => onPress(key)}
        style={[styles.option, { borderColor: selected ? colors.vermilion : colors.border, backgroundColor: colors.surface }]}
      >
        <Text style={[styles.optionLabel, { color: colors.text }]}>{label}</Text>
        <Text style={[styles.optionHint, { color: colors.textMuted }]}>{hint}</Text>
      </Pressable>
    );
  }

  function levelChips(value: OfferedLevel | null, onPress: (level: OfferedLevel) => void, labelPrefix = '') {
    return (
      <View style={styles.chips}>
        {OFFERED_LEVELS.map((candidate) => {
          const selected = value === candidate;
          return (
            <Pressable
              key={candidate}
              accessibilityRole="button"
              accessibilityLabel={`${labelPrefix}HSK ${candidate}`}
              accessibilityState={{ selected }}
              onPress={() => onPress(candidate)}
              style={[
                styles.chip,
                {
                  borderColor: selected ? colors.vermilion : colors.border,
                  backgroundColor: selected ? colors.vermilion : colors.surface,
                },
              ]}
            >
              <Text style={[styles.chipLabel, { color: selected ? colors.surface : colors.text }]}>{`HSK ${candidate}`}</Text>
            </Pressable>
          );
        })}
      </View>
    );
  }

  const previous = busy ? undefined : PREVIOUS[step];

  return (
    <View style={styles.container}>
      <View style={styles.stepRow}>
        <Text style={[styles.stepLabel, { color: colors.textMuted }]}>{`Paso ${STEP_NUMBER[step]} de 4`}</Text>
        {previous ? (
          <Pressable accessibilityRole="button" onPress={() => setStep(previous)}>
            <Text style={[styles.back, { color: colors.vermilion }]}>Atrás</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <ErrorBanner message={error} onRetry={() => void createPlan()} /> : null}

      {step === 'welcome' ? (
        <>
          <Text style={[styles.title, { color: colors.text }]}>Chino en español, nivel a nivel</Text>
          {HOW_IT_WORKS.map((line) => (
            <Text key={line} style={[styles.body, { color: colors.text }]}>{`·  ${line}`}</Text>
          ))}
          <Button label="Continuar" onPress={() => setStep('start')} />
        </>
      ) : null}

      {step === 'start' ? (
        <>
          <Text style={[styles.title, { color: colors.text }]}>¿Desde dónde empiezas?</Text>
          <View style={styles.options}>
            {STARTS.map((entry) => option(entry.key, entry.label, entry.hint, start === entry.key, setStart))}
          </View>
          {start === 'pick' ? levelChips(pickedLevel, setPickedLevel) : null}
          <Button label="Continuar" disabled={!canStart} onPress={continueFromStart} />
        </>
      ) : null}

      {step === 'diagnostic' ? (
        <>
          <Text style={[styles.title, { color: colors.text }]}>Veamos qué sabes ya</Text>
          <Text style={[styles.body, { color: colors.textMuted }]}>
            Lo que reconozcas no te llegará como nuevo. Puedes saltarlo.
          </Text>
          <DiagnosticStep onDone={finishDiagnostic} />
        </>
      ) : null}

      {step === 'goal' ? (
        <>
          <Text style={[styles.title, { color: colors.text }]}>¿Para qué estudias?</Text>
          <View style={styles.options}>
            {GOALS.map((entry) => option(entry.key, entry.label, entry.hint, goal === entry.key, setGoal))}
          </View>

          {goal === 'exam' ? (
            <>
              <Text style={[styles.subtitle, { color: colors.text }]}>¿De qué nivel es el examen?</Text>
              {levelChips(chosenExamLevel, setExamLevel, 'Examen de ')}
              <Text style={[styles.subtitle, { color: colors.text }]}>¿Cuándo es? (opcional)</Text>
              <Card>
                <CalendarPicker value={examDate} onChange={setExamDate} today={today} />
              </Card>
              {examDate ? (
                <Button label="Aún no tengo fecha" variant="outline" onPress={() => setExamDate(null)} />
              ) : (
                <Text style={[styles.optionHint, { color: colors.textMuted }]}>Sin fecha también vale: puedes ponerla luego en Tú.</Text>
              )}
            </>
          ) : null}

          <Button label="Crear mi plan" disabled={goal === null || busy} onPress={() => void createPlan()} />
        </>
      ) : null}

      {step === 'done' ? (
        <>
          <Text style={[styles.title, { color: colors.text }]}>Tu plan está listo</Text>
          <Card>
            <Text style={[styles.body, { color: colors.text }]}>{`Empiezas en HSK ${level}.`}</Text>
            <Text style={[styles.body, { color: colors.text }]}>
              {goal === 'exam'
                ? `Objetivo: examen de HSK ${chosenExamLevel}, ${examDate ? `el ${spanishDate(examDate)}` : 'sin fecha todavía'}.`
                : 'Objetivo: aprender chino a tu ritmo.'}
            </Text>
          </Card>
          <Text style={[styles.body, { color: colors.textMuted }]}>
            Hoy ya tienes tus primeras palabras. Puedes cambiar el objetivo cuando quieras.
          </Text>
          <Button label="Empezar" onPress={() => void begin()} />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: tokens.spacing.md },
  stepRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  back: { fontSize: tokens.fontSize.md, fontWeight: '700' },
  stepLabel: { fontSize: tokens.fontSize.sm, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  title: { fontSize: tokens.fontSize.xl, fontWeight: '800' },
  subtitle: { fontSize: tokens.fontSize.md, fontWeight: '700' },
  body: { fontSize: tokens.fontSize.md, lineHeight: 22 },
  options: { gap: tokens.spacing.sm },
  option: { borderWidth: 1.5, borderRadius: tokens.radius.md, padding: tokens.spacing.md, gap: 2 },
  optionLabel: { fontSize: tokens.fontSize.md, fontWeight: '700' },
  optionHint: { fontSize: tokens.fontSize.sm },
  chips: { flexDirection: 'row', gap: tokens.spacing.sm },
  chip: { flex: 1, borderWidth: 1.5, borderRadius: tokens.radius.md, paddingVertical: tokens.spacing.sm, alignItems: 'center' },
  chipLabel: { fontSize: tokens.fontSize.md, fontWeight: '700' },
});
