import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

/** Un grupo de filas de ajustes con su título, separadas por una línea fina. */
export function SettingsGroup({ title, children }: { title?: string; children: ReactNode }) {
  const { colors } = useTheme();
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.group}>
      {title ? <Text style={[styles.title, { color: colors.vermilion }]}>{title}</Text> : null}
      <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {rows.map((row, index) => (
          <Fragment key={index}>
            {index > 0 ? <View style={[styles.divider, { backgroundColor: colors.border }]} /> : null}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

/**
 * Una fila que lleva a otra pantalla: el nombre del ajuste, su valor actual y una
 * flecha. El valor deja reconocer el ajuste antes de abrirlo.
 */
export function LinkRow({ label, value, onPress }: { label: string; value?: string; onPress(): void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={value ? { text: value } : undefined}
      onPress={onPress}
      style={({ pressed }) => [styles.link, pressed ? { opacity: 0.6 } : null]}
    >
      <Text style={[styles.linkLabel, { color: colors.text }]}>{label}</Text>
      <View style={styles.linkTrail}>
        {value ? <Text style={[styles.linkValue, { color: colors.textMuted }]}>{value}</Text> : null}
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { gap: tokens.spacing.sm },
  title: { fontSize: tokens.fontSize.xs, fontWeight: '700', letterSpacing: 0.8 },
  panel: {
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    paddingHorizontal: tokens.spacing.lg,
    paddingVertical: tokens.spacing.md,
    gap: tokens.spacing.sm,
  },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: tokens.spacing.xs },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    gap: tokens.spacing.md,
  },
  linkLabel: { fontSize: tokens.fontSize.md, fontWeight: '600', flexShrink: 1 },
  linkTrail: { flexDirection: 'row', alignItems: 'center', gap: tokens.spacing.xs },
  linkValue: { fontSize: tokens.fontSize.md },
});
