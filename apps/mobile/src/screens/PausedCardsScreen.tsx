import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { toUserMessage, type LearnerSkillState } from '@hanyu/data';
import { useFocusEffect } from 'expo-router';
import { getData } from '../lib/data';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { ErrorBanner } from '../ui/ErrorBanner';
import { Screen } from '../ui/Screen';
import { SettingsGroup } from '../ui/SettingsGroup';

/**
 * Repasos → Tarjetas pausadas: las que se han fallado tantas veces que la app las
 * aparta de los repasos. «Reactivar» las devuelve a la cola.
 */
export default function PausedCardsScreen() {
  const { colors } = useTheme();
  const [paused, setPaused] = useState<LearnerSkillState[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setPaused(await getData().skills.getLeechStates('recognition'));
    } catch (caught) {
      setError(toUserMessage(caught));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function reactivate(state: LearnerSkillState) {
    setError('');
    try {
      await getData().skills.clearLeech({
        target_kind: state.target_kind,
        target_id: state.target_id,
        skill: state.skill,
      });
      setPaused((current) => current?.filter((entry) => entry.id !== state.id) ?? null);
    } catch (caught) {
      setError(toUserMessage(caught));
    }
  }

  return (
    <Screen topInset={false}>
      <Text style={[styles.intro, { color: colors.textMuted }]}>
        Cuando fallas una tarjeta muchas veces, deja de salir en los repasos para que no te
        atasque. Reactívala cuando quieras volver a intentarlo.
      </Text>

      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      {paused === null ? (
        error ? null : <ActivityIndicator accessibilityLabel="Cargando las tarjetas pausadas" />
      ) : paused.length === 0 ? (
        <EmptyState title="No tienes tarjetas en pausa" body="Si alguna se atasca, aparecerá aquí." />
      ) : (
        <SettingsGroup>
          {paused.map((state) => (
            <View key={state.id} style={styles.row}>
              <Text style={[styles.label, { color: colors.text }]}>
                {state.word?.hanzi ?? `Palabra ${state.target_id}`} · {state.lapses} {state.lapses === 1 ? 'fallo' : 'fallos'}
              </Text>
              <Button label="Reactivar" variant="outline" fitLabel onPress={() => void reactivate(state)} />
            </View>
          ))}
        </SettingsGroup>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: tokens.fontSize.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacing.md },
  label: { fontSize: tokens.fontSize.md, fontWeight: '600', flexShrink: 1 },
});
