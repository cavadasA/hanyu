import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { getData } from '../lib/data';
import { daysBetween, examCountdownText } from '../reminders/plan';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

/**
 * Bajo la fecha de Hoy, para quien estudia para el examen: cuántos días quedan.
 * La fecha la pone la persona en Tú → Plan de estudio; sin examen, no se ve nada.
 * `refresh` cambia cada vez que Hoy recarga, para releer el objetivo al volver de Tú.
 */
export function ExamCountdown({ now, refresh }: { now?: Date; refresh?: unknown } = {}) {
  const { colors } = useTheme();
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => getData().settings.getSettings())
      .then((settings) => {
        const value = settings as { goal?: string; exam_date?: string | null; exam_level?: number | null } | null;
        if (cancelled) return;
        if (value?.goal !== 'exam' || !value.exam_date) {
          setText(null);
          return;
        }
        setText(examCountdownText(daysBetween(now ?? new Date(), value.exam_date), value.exam_level));
      })
      .catch(() => {
        if (!cancelled) setText(null);
      });
    return () => {
      cancelled = true;
    };
  }, [now, refresh]);

  if (!text) return null;
  return <Text style={[styles.line, { color: colors.vermilion }]}>{text}</Text>;
}

const styles = StyleSheet.create({
  line: { fontSize: tokens.fontSize.sm, fontWeight: '600', marginTop: tokens.spacing.xs },
});
