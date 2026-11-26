import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];
const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function toIso(year: number, month: number, day: number) {
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

function parseIso(value: string | null): { year: number; month: number; day: number } | null {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  return match ? { year: Number(match[1]), month: Number(match[2]) - 1, day: Number(match[3]) } : null;
}

/**
 * Calendario de un mes para elegir una fecha futura (la del examen). Semana de
 * lunes a domingo; los días anteriores a hoy no se pueden elegir.
 */
export function CalendarPicker({
  value,
  onChange,
  today = new Date(),
}: {
  value: string | null;
  onChange(date: string): void;
  today?: Date;
}) {
  const { colors } = useTheme();
  const selected = parseIso(value);
  const [shown, setShown] = useState(() =>
    selected ? { year: selected.year, month: selected.month } : { year: today.getFullYear(), month: today.getMonth() },
  );
  const todayIso = toIso(today.getFullYear(), today.getMonth(), today.getDate());
  const canGoBack =
    shown.year > today.getFullYear() || (shown.year === today.getFullYear() && shown.month > today.getMonth());

  const daysInMonth = new Date(shown.year, shown.month + 1, 0).getDate();
  // getDay(): 0 es domingo. Con la semana en lunes, el lunes ocupa la columna 0.
  const leading = (new Date(shown.year, shown.month, 1).getDay() + 6) % 7;
  const cells: (number | null)[] = [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];

  function move(delta: number) {
    setShown(({ year, month }) => {
      const next = month + delta;
      return { year: year + Math.floor(next / 12), month: ((next % 12) + 12) % 12 };
    });
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mes anterior"
          accessibilityState={{ disabled: !canGoBack }}
          disabled={!canGoBack}
          onPress={() => move(-1)}
          style={[styles.arrow, { opacity: canGoBack ? 1 : 0.3 }]}
        >
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]}>{`${MONTHS[shown.month]} de ${shown.year}`}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mes siguiente"
          onPress={() => move(1)}
          style={styles.arrow}
        >
          <Ionicons name="chevron-forward" size={20} color={colors.text} />
        </Pressable>
      </View>

      <View style={styles.grid}>
        {WEEKDAYS.map((weekday) => (
          <Text key={weekday} style={[styles.cell, styles.weekday, { color: colors.textMuted }]}>
            {weekday}
          </Text>
        ))}
        {cells.map((day, index) => {
          if (day === null) return <View key={`empty-${index}`} style={styles.cell} />;
          const iso = toIso(shown.year, shown.month, day);
          const past = iso < todayIso;
          const isSelected = iso === value;
          return (
            <Pressable
              key={iso}
              accessibilityRole="button"
              accessibilityLabel={`${day} de ${MONTHS[shown.month]} de ${shown.year}`}
              accessibilityState={{ disabled: past, selected: isSelected }}
              disabled={past}
              onPress={() => onChange(iso)}
              style={[styles.cell, isSelected ? { backgroundColor: colors.vermilion, borderRadius: 999 } : null]}
            >
              <Text
                style={[
                  styles.day,
                  { color: isSelected ? colors.onAccent : past ? colors.textMuted : colors.text },
                  past ? { opacity: 0.4 } : null,
                ]}
              >
                {String(day)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: tokens.spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { padding: tokens.spacing.sm },
  title: { fontSize: tokens.fontSize.md, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  // Altura fija: con aspectRatio, Yoga reservaba filas de más al envolver la cuadrícula.
  cell: { width: `${100 / 7}%`, height: 40, alignItems: 'center', justifyContent: 'center' },
  weekday: { fontSize: tokens.fontSize.xs, fontWeight: '700', textAlign: 'center', textAlignVertical: 'center' },
  day: { fontSize: tokens.fontSize.sm, fontWeight: '600' },
});
