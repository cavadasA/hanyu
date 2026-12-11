import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { TONES, type Tone } from '@hanyu/domain';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { loadToneRounds, toneHistory, type ToneHistory } from './toneHistory';

const ORDINAL: Record<Tone, string> = { 1: '1.er tono', 2: '2.º tono', 3: '3.er tono', 4: '4.º tono' };

/** El tono con menos acierto acumulado, si alguno no está al 100 %. */
export function weakestTone(history: ToneHistory): Tone | null {
  let weakest: Tone | null = null;
  for (const tone of TONES) {
    const rate = history.rate[tone];
    if (rate === undefined || rate >= 100) continue;
    if (weakest === null || rate < (history.rate[weakest] ?? 100)) weakest = tone;
  }
  return weakest;
}

/** Oído para los tonos: el acierto de todas las rondas del entrenador, tono a tono. */
export function ToneProgressCard() {
  const { colors } = useTheme();
  const router = useRouter();
  const [history, setHistory] = useState<ToneHistory | null>(null);

  // Se relee al volver del entrenador.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void loadToneRounds().then((rounds) => {
        if (!cancelled) setHistory(toneHistory(rounds));
      });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  if (!history) return null;

  const weakest = weakestTone(history);

  return (
    <Card style={styles.card}>
      <Text style={[styles.title, { color: colors.text }]}>Tonos</Text>
      {history.rounds === 0 ? (
        <Text style={[styles.caption, { color: colors.textMuted }]}>
          Aún no has entrenado el oído. En dos minutos sabrás qué tonos confundes.
        </Text>
      ) : (
        <>
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            {`Acierto en ${history.rounds === 1 ? 'tu ronda' : `tus ${history.rounds} rondas`} del entrenador`}
          </Text>
          {TONES.map((tone) => {
            const rate = history.rate[tone];
            return (
              <View
                key={tone}
                style={styles.row}
                accessibilityLabel={rate === undefined ? `${ORDINAL[tone]}: sin datos` : `${ORDINAL[tone]}: ${rate} %`}
              >
                <Text style={[styles.label, { color: colors.text }]}>{ORDINAL[tone]}</Text>
                <View style={[styles.track, { backgroundColor: colors.border }]}>
                  <View
                    style={[
                      styles.fill,
                      {
                        width: `${rate ?? 0}%`,
                        backgroundColor: rate === 100 ? colors.success : colors.vermilion,
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.value, { color: colors.textMuted }]}>
                  {rate === undefined ? '—' : `${rate} %`}
                </Text>
              </View>
            );
          })}
          {weakest ? (
            <Text style={[styles.caption, { color: colors.text }]}>
              {`El que más te cuesta: el ${ORDINAL[weakest]}.`}
            </Text>
          ) : null}
        </>
      )}
      <Button
        label={weakest ? `Entrenar el ${ORDINAL[weakest]}` : 'Entrenar los tonos'}
        variant="outline"
        onPress={() =>
          router.push(weakest ? { pathname: '/tones', params: { focus: String(weakest) } } : '/tones')
        }
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: tokens.spacing.sm },
  title: { fontSize: tokens.fontSize.md, fontWeight: '700' },
  caption: { fontSize: tokens.fontSize.sm, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.spacing.sm },
  label: { width: 72, fontSize: tokens.fontSize.sm },
  track: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  value: { width: 44, textAlign: 'right', fontSize: tokens.fontSize.sm },
});
