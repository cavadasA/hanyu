import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { ForecastDay } from '@hanyu/domain';
import { getData } from '../lib/data';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Card } from '../ui/Card';

const INITIAL = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
const WEEKDAY = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const BAR_MAX = 64;

const weekday = (date: string) => new Date(`${date}T12:00:00`).getDay();

/** Cómo se llama el día `i` de la previsión: hoy, mañana o el día de la semana. */
export function forecastDayName(day: ForecastDay, i: number): string {
  if (i === 0) return 'hoy';
  if (i === 1) return 'mañana';
  return `el ${WEEKDAY[weekday(day.date)]}`;
}

function repasos(n: number) {
  return n === 1 ? '1 repaso' : `${n} repasos`;
}

/** Progreso → cuántos repasos te esperan cada día de la próxima semana. */
export function ReviewForecastCard() {
  const { colors } = useTheme();
  const [forecast, setForecast] = useState<ForecastDay[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      Promise.resolve()
        .then(() => getData().flashcards.getFlashcardStats())
        .then((stats) => {
          if (!cancelled) setForecast(stats.forecast?.length ? stats.forecast : null);
        })
        .catch(() => {
          if (!cancelled) setForecast(null);
        });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  if (!forecast) return null;

  const total = forecast.reduce((sum, day) => sum + day.count, 0);
  const max = Math.max(...forecast.map((day) => day.count));
  const busiest = forecast.findIndex((day) => day.count === max);

  return (
    <Card style={styles.card}>
      <Text style={[styles.title, { color: colors.text }]}>Repasos de la semana</Text>
      <Text style={[styles.caption, { color: colors.textMuted }]}>
        {total === 0
          ? 'No tienes repasos programados para los próximos 7 días.'
          : `${repasos(total)} en los próximos 7 días si vas al día.`}
      </Text>
      <View style={styles.chart}>
        {forecast.map((day, i) => (
          <View
            key={day.date}
            style={styles.column}
            accessible
            accessibilityLabel={`${forecastDayName(day, i)}: ${repasos(day.count)}`}
          >
            <Text style={[styles.count, { color: colors.textMuted }]}>{day.count}</Text>
            <View
              style={[
                styles.bar,
                {
                  height: max > 0 ? Math.max(4, Math.round((day.count / max) * BAR_MAX)) : 4,
                  backgroundColor: day.count > 0 ? colors.vermilion : colors.border,
                },
              ]}
            />
            <Text style={[styles.day, { color: i === 0 ? colors.text : colors.textMuted }]}>
              {i === 0 ? 'Hoy' : INITIAL[weekday(day.date)]}
            </Text>
          </View>
        ))}
      </View>
      {total > 0 ? (
        <Text style={[styles.caption, { color: colors.text }]}>
          {`El día más cargado: ${forecastDayName(forecast[busiest], busiest)}, con ${repasos(max)}.`}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: tokens.spacing.sm },
  title: { fontSize: tokens.fontSize.md, fontWeight: '700' },
  caption: { fontSize: tokens.fontSize.sm, lineHeight: 20 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: tokens.spacing.xs, paddingTop: tokens.spacing.xs },
  column: { flex: 1, alignItems: 'center', gap: 4 },
  count: { fontSize: tokens.fontSize.xs },
  bar: { width: '70%', borderRadius: 4 },
  day: { fontSize: tokens.fontSize.xs, fontWeight: '600' },
});
