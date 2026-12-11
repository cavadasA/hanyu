import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { CardOrder } from '@hanyu/data';
import { useUserSettings } from '../settings/useUserSettings';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { ErrorBanner } from '../ui/ErrorBanner';
import { NumberRow } from '../ui/NumberRow';
import { OptionRow } from '../ui/OptionRow';
import { Screen } from '../ui/Screen';
import { SettingsGroup } from '../ui/SettingsGroup';

const ORDERS: readonly CardOrder[] = ['due', 'frequency'];
const ORDER_LABELS: Record<CardOrder, string> = { due: 'Por vencimiento', frequency: 'Por frecuencia' };
const RETENTION_OPTIONS = [
  { value: 0.85, label: 'Relajado', detail: '0,85' },
  { value: 0.9, label: 'Equilibrado', detail: '0,90' },
  { value: 0.95, label: 'Exigente', detail: '0,95' },
] as const;
const RETENTION_DETAILS = Object.fromEntries(RETENTION_OPTIONS.map((option) => [option.label, option.detail]));

/**
 * Repasos → Ajustes de repaso: cuántas tarjetas entran cada día y cómo se programan.
 * Son ajustes de la cuenta, no de un mazo. La retención y el orden van plegados.
 */
export default function ReviewSettingsScreen() {
  const { colors } = useTheme();
  const { settings, loading, saving, error, load, save } = useUserSettings();
  const [advanced, setAdvanced] = useState(false);

  if (loading && !settings) {
    return (
      <Screen scroll={false} topInset={false}>
        <ActivityIndicator />
      </Screen>
    );
  }

  return (
    <Screen topInset={false}>
      {error ? <ErrorBanner message={error} onRetry={load} /> : null}
      <Text style={[styles.intro, { color: colors.textMuted }]}>
        Valen para todos tus mazos. Más tarjetas nuevas hoy son más repasos en los próximos días.
      </Text>

      {settings ? (
        <>
          <SettingsGroup title="CADA DÍA">
            <NumberRow
              label="Tarjetas nuevas al día"
              value={settings.new_cards_per_day}
              min={0}
              max={100}
              step={5}
              onChange={(new_cards_per_day) => void save({ new_cards_per_day })}
              disabled={saving}
            />
            <NumberRow
              label="Límite de repasos al día"
              value={settings.review_limit_per_day}
              min={10}
              max={999}
              step={10}
              onChange={(review_limit_per_day) => void save({ review_limit_per_day })}
              disabled={saving}
            />
            <NumberRow
              label="Tamaño de la sesión"
              value={settings.session_size}
              min={5}
              max={200}
              step={5}
              onChange={(session_size) => void save({ session_size })}
              disabled={saving}
            />
          </SettingsGroup>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Opciones avanzadas"
            accessibilityState={{ expanded: advanced }}
            onPress={() => setAdvanced((open) => !open)}
            style={styles.toggle}
          >
            <Text style={[styles.toggleLabel, { color: colors.text }]}>Opciones avanzadas</Text>
            <Ionicons name={advanced ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
          </Pressable>

          {advanced ? (
            <SettingsGroup>
              <OptionRow
                label="Retención objetivo"
                value={
                  RETENTION_OPTIONS.find((option) => option.value === settings.request_retention)?.label
                    ?? RETENTION_OPTIONS[1].label
                }
                options={RETENTION_OPTIONS.map((option) => option.label)}
                sublabels={RETENTION_DETAILS}
                onChange={(label) => {
                  const option = RETENTION_OPTIONS.find((entry) => entry.label === label);
                  if (option) void save({ request_retention: option.value });
                }}
                disabled={saving}
              />
              <Text style={[styles.hint, { color: colors.textMuted }]}>
                Cuánto quieres acordarte al repasar. Más exigente, repasos más a menudo.
              </Text>
              <OptionRow
                label="Orden de las tarjetas"
                value={settings.card_order}
                options={ORDERS}
                labels={ORDER_LABELS}
                onChange={(card_order) => void save({ card_order })}
                disabled={saving}
              />
            </SettingsGroup>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: tokens.fontSize.sm },
  hint: { fontSize: tokens.fontSize.sm },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  toggleLabel: { fontSize: tokens.fontSize.md, fontWeight: '600' },
});
