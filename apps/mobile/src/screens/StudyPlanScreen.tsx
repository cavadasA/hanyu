import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { toUserMessage } from '@hanyu/data';
import { useFocusEffect, useRouter } from 'expo-router';
import { getData } from '../lib/data';
import { OFFERED_LEVELS } from '../onboarding/placement';
import { loadReminderPrefs } from '../reminders/reminders';
import { GOAL_LABELS, levelChangeMessage, longDate } from '../settings/studyPlan';
import { useUserSettings } from '../settings/useUserSettings';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { CalendarPicker } from '../ui/CalendarPicker';
import { ErrorBanner } from '../ui/ErrorBanner';
import { OptionRow } from '../ui/OptionRow';
import { Screen } from '../ui/Screen';
import { LinkRow, SettingsGroup } from '../ui/SettingsGroup';

// Plan 16: sólo los niveles con contenido (OFFERED_LEVELS).
const LEVELS = OFFERED_LEVELS.map(String) as readonly string[];
const EXAM_LEVEL_LABELS: Record<string, string> = Object.fromEntries(LEVELS.map((level) => [level, `HSK ${level}`]));
const GOALS = ['learn', 'exam'] as const;

/**
 * Tú → Plan de estudio (también desde el nivel de Hoy): qué nivel se estudia, para
 * qué y, con examen, de qué nivel y cuándo. La fecha se elige con el mismo calendario
 * del onboarding.
 */
export default function StudyPlanScreen({ today }: { today?: Date } = {}) {
  const { colors } = useTheme();
  const router = useRouter();
  const { settings, setSettings, loading, saving, setSaving, error, setError, load, save } = useUserSettings();
  const [choosingDate, setChoosingDate] = useState(false);
  const [reminder, setReminder] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void loadReminderPrefs()
        .then((prefs) => {
          if (!cancelled) setReminder(prefs.enabled ? prefs.time : 'Desactivado');
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }, []),
  );

  if (loading && !settings) {
    return (
      <Screen scroll={false} topInset={false}>
        <ActivityIndicator />
      </Screen>
    );
  }

  function confirmLevel(level: number) {
    if (!settings || saving || level === settings.current_level) return;
    Alert.alert(
      level > settings.current_level ? `¿Pasar a HSK ${level}?` : `¿Volver a HSK ${level}?`,
      levelChangeMessage(settings.current_level, level),
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: `Cambiar a HSK ${level}`, onPress: () => void changeLevel(level) },
      ],
    );
  }

  /** Cambio de nivel a mano (Plan 16): el nivel y el mazo de ese nivel. */
  async function changeLevel(level: number) {
    if (saving || !settings) return;
    const previous = settings;
    setSaving(true);
    setError('');
    setSettings({ ...settings, current_level: level });
    try {
      await getData().level.setCurrentLevel(level);
    } catch (caught) {
      setSettings(previous);
      setError(toUserMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  function changeGoal(goal: 'learn' | 'exam') {
    if (!settings || saving || goal === settings.goal) return;
    if (goal === 'exam') {
      void save({ goal: 'exam', exam_level: settings.exam_level ?? settings.current_level });
      return;
    }
    const leave = () => {
      setChoosingDate(false);
      void save({ goal: 'learn', exam_level: null, exam_date: null });
    };
    if (!settings.exam_date) {
      leave();
      return;
    }
    Alert.alert(
      '¿Dejar de preparar el examen?',
      `Se quitará la fecha de tu examen de HSK ${settings.exam_level ?? settings.current_level} `
        + `(${longDate(settings.exam_date)}) y Hoy dejará de proponerte el simulacro.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Dejar el examen', style: 'destructive', onPress: leave },
      ],
    );
  }

  async function chooseDate(date: string) {
    if (await save({ exam_date: date })) setChoosingDate(false);
  }

  return (
    <Screen topInset={false}>
      {error ? <ErrorBanner message={error} onRetry={load} /> : null}

      {settings ? (
        <>
          <SettingsGroup title="QUÉ ESTUDIAS">
            <OptionRow
              label="Nivel de estudio"
              value={String(settings.current_level)}
              options={LEVELS}
              onChange={(level) => confirmLevel(Number(level))}
              disabled={saving}
            />
            <OptionRow
              label="Meta"
              value={settings.goal === 'exam' ? 'exam' : 'learn'}
              options={GOALS}
              labels={GOAL_LABELS}
              onChange={(goal) => changeGoal(goal)}
              disabled={saving}
            />
          </SettingsGroup>

          {settings.goal === 'exam' ? (
            <SettingsGroup title="TU EXAMEN">
              <OptionRow
                label="Examen objetivo"
                value={String(settings.exam_level ?? settings.current_level)}
                options={LEVELS}
                labels={EXAM_LEVEL_LABELS}
                onChange={(level) => void save({ exam_level: Number(level) })}
                disabled={saving}
              />
              <View style={styles.dateBlock}>
                <View style={styles.dateHeader}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>Fecha del examen</Text>
                  <Text style={[styles.dateValue, { color: settings.exam_date ? colors.text : colors.textMuted }]}>
                    {settings.exam_date ? longDate(settings.exam_date) : 'Sin fecha'}
                  </Text>
                </View>
                {choosingDate ? (
                  <CalendarPicker value={settings.exam_date ?? null} onChange={(date) => void chooseDate(date)} today={today} />
                ) : null}
                <View style={styles.dateActions}>
                  <Button
                    label={choosingDate ? 'Cerrar el calendario' : settings.exam_date ? 'Cambiar la fecha' : 'Elegir la fecha del examen'}
                    variant="outline"
                    onPress={() => setChoosingDate((open) => !open)}
                    disabled={saving}
                  />
                  {settings.exam_date ? (
                    <Button
                      label="Quitar la fecha"
                      variant="secondary"
                      onPress={() => {
                        setChoosingDate(false);
                        void save({ exam_date: null });
                      }}
                      disabled={saving}
                    />
                  ) : null}
                </View>
              </View>
            </SettingsGroup>
          ) : null}

          <SettingsGroup title="CONSTANCIA">
            <LinkRow
              label="Recordatorio diario"
              value={reminder ?? undefined}
              onPress={() => router.push('/you/settings')}
            />
          </SettingsGroup>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  dateBlock: { gap: tokens.spacing.sm },
  dateHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: tokens.spacing.md },
  rowLabel: { fontSize: tokens.fontSize.md, fontWeight: '600' },
  dateValue: { fontSize: tokens.fontSize.md, flexShrink: 1, textAlign: 'right' },
  dateActions: { gap: tokens.spacing.sm },
});
