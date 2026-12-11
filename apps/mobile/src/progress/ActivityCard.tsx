import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { activityGrid, type ActivityDay, type ActivityGrid, type ActivityLevel } from '@hanyu/domain';
import { getData } from '../lib/data';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Card } from '../ui/Card';

const WEEKS = 12;
const DAY_LABELS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const OPACITY: Record<ActivityLevel, number> = { 0: 0, 1: 0.3, 2: 0.55, 3: 0.8, 4: 1 };

/**
 * AAAA-MM-DD del día con que el servidor guarda la actividad: `user_stats.date`
 * se escribe en UTC, así que «hoy» también se cuenta en UTC. Con el día local,
 * entre medianoche y la 1:00 (o las 2:00 en verano) en España la casilla de hoy
 * salía vacía y la actividad caía en la de ayer.
 */
export function statsDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Cómo va esta semana frente a la anterior, en una frase. */
export function weekComparison(grid: ActivityGrid): string {
  const { thisWeek, lastWeek } = grid;
  const now = `Esta semana: ${plural(thisWeek.days, 'día', 'días')} de estudio y ${plural(thisWeek.activity, 'actividad', 'actividades')}.`;
  if (lastWeek.activity === 0) return now;
  const before = `La anterior: ${plural(lastWeek.days, 'día', 'días')} y ${lastWeek.activity}.`;
  return `${now} ${before}`;
}

/** Constancia: las últimas 12 semanas, día a día, y esta semana frente a la anterior. */
export function ActivityCard({ now }: { now?: Date } = {}) {
  const { colors } = useTheme();
  const [days, setDays] = useState<ActivityDay[] | null>(null);

  // Al volver a Progreso (la pestaña sigue montada) se recarga, como las otras tarjetas.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      Promise.resolve()
        .then(() => getData().stats.getDashboard())
        .then((dashboard) => {
          const heatmap = ((dashboard as { heatmap?: ActivityDay[] } | null)?.heatmap ?? []) as ActivityDay[];
          if (!cancelled) setDays(heatmap);
        })
        .catch(() => {
          if (!cancelled) setDays(null);
        });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  if (!days) return null;

  const grid = activityGrid(days, statsDate(now), WEEKS);

  return (
    <Card style={styles.card}>
      <Text style={[styles.title, { color: colors.text }]}>Constancia</Text>
      <Text style={[styles.caption, { color: colors.textMuted }]}>
        {`${plural(grid.activeDays, 'día', 'días')} con estudio en las últimas ${WEEKS} semanas`}
      </Text>

      <View style={styles.grid} accessibilityLabel={`Calendario de estudio: ${grid.activeDays} días con estudio`}>
        <View style={styles.column}>
          {DAY_LABELS.map((label, index) => (
            <Text key={index} style={[styles.dayLabel, { color: colors.textMuted }]}>
              {index % 2 === 0 ? label : ''}
            </Text>
          ))}
        </View>
        {grid.weeks.map((week) => (
          <View key={week[0].date} style={styles.column}>
            {week.map((cell) => (
              <View
                key={cell.date}
                testID={`activity-${cell.date}`}
                style={[
                  styles.cell,
                  cell.future
                    ? { backgroundColor: 'transparent' }
                    : cell.level === 0
                      ? { backgroundColor: colors.border }
                      : { backgroundColor: colors.vermilion, opacity: OPACITY[cell.level] },
                ]}
              />
            ))}
          </View>
        ))}
      </View>

      <Text style={[styles.week, { color: colors.text }]}>{weekComparison(grid)}</Text>
    </Card>
  );
}

const CELL = 14;

const styles = StyleSheet.create({
  card: { gap: tokens.spacing.sm },
  title: { fontSize: tokens.fontSize.md, fontWeight: '700' },
  caption: { fontSize: tokens.fontSize.sm },
  grid: { flexDirection: 'row', gap: 4, marginTop: tokens.spacing.xs },
  column: { gap: 4 },
  dayLabel: { height: CELL, fontSize: 10, lineHeight: CELL, width: 12 },
  cell: { width: CELL, height: CELL, borderRadius: 3 },
  week: { fontSize: tokens.fontSize.sm, lineHeight: 20 },
});
