import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { GrammarPoint } from '@hanyu/data';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

/**
 * La gramática de la lectura, plegada en una píldora «Gramática · N puntos»: antes
 * era una tarjeta grande que empujaba el texto media pantalla hacia abajo.
 */
export function GrammarNote({ points }: { points: Pick<GrammarPoint, 'code' | 'title' | 'title_es' | 'category'>[] }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);

  if (points.length === 0) {
    return null;
  }

  const label = `Gramática · ${points.length} ${points.length === 1 ? 'punto' : 'puntos'}`;

  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={label}
        onPress={() => setOpen(value => !value)}
        style={[styles.pill, { borderColor: colors.border }]}
      >
        <Text style={[styles.pillText, { color: colors.text }]}>{label}</Text>
        <Text style={[styles.chevron, { color: colors.textMuted }]}>{open ? '⌃' : '⌄'}</Text>
      </Pressable>
      {open ? (
        <View style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {points.map(point => (
            <View key={point.code} style={styles.point}>
              <Text style={[styles.title, { color: colors.text }]}>{point.title}</Text>
              {point.title_es ? (
                <Text style={[styles.meta, { color: colors.text }]}>{point.title_es}</Text>
              ) : null}
              <Text style={[styles.meta, { color: colors.textMuted }]}>
                {point.code}{point.category ? ` · ${point.category}` : ''}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: tokens.spacing.sm, alignItems: 'flex-start' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.sm,
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  pillText: { fontSize: tokens.fontSize.sm, fontWeight: '600' },
  chevron: { fontSize: tokens.fontSize.sm },
  list: {
    alignSelf: 'stretch',
    gap: tokens.spacing.md,
    padding: tokens.spacing.md,
    borderRadius: tokens.radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  point: { gap: 2 },
  title: { fontSize: tokens.fontSize.md, fontWeight: '700' },
  meta: { fontSize: tokens.fontSize.sm },
});
