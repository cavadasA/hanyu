import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getData } from '../lib/data';
import { daysBetween, examCountdownText } from '../reminders/plan';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

/**
 * Bajo la fecha de Hoy, para quien estudia para el examen: cuántos días quedan.
 * La fecha la pone la persona en Tú → Plan de estudio; sin examen, no se ve nada.
 * `refresh` cambia cada vez que Hoy recarga, para releer el objetivo al volver de Tú.
 * Con `onPress` es un enlace (en Hoy, al plan de estudio, donde se cambia la fecha).
 */
export function ExamCountdown({ now, refresh, onPress }: { now?: Date; refresh?: unknown; onPress?: () => void } = {}) {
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
  if (!onPress) return <Text style={[styles.line, { color: colors.vermilion }]}>{text}</Text>;
  // La flecha va dentro del texto: así fluye con él y no le quita ancho.
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${text} Abrir el plan de estudio`}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => (pressed ? { opacity: 0.6 } : null)}
    >
      <Text style={[styles.line, { color: colors.vermilion }]}>
        {`${text} `}
        <Ionicons name="chevron-forward" size={13} color={colors.vermilion} />
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { fontSize: tokens.fontSize.sm, fontWeight: '600', marginTop: tokens.spacing.xs },
});
