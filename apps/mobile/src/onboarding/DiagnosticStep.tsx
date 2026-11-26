import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { toUserMessage, type HskLevel, type Word } from '@hanyu/data';
import { getData } from '../lib/data';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ErrorBanner } from '../ui/ErrorBanner';

/** Niveles de las palabras del diagnóstico. El que abarca HSK 1–3 es del Plan 16. */
export const DIAGNOSTIC_LEVELS: HskLevel[] = [1, 2];
const SAMPLE_SIZE = 12;

export type DiagnosticAnswer = { word_id: number; known: boolean };

/**
 * Doce palabras de HSK 1 y 2: «Ya la sé» o «No la sé». Lo reconocido no se
 * enseña como nuevo. Siempre se puede saltar: obligar a un cuestionario antes
 * del primer valor es una de las anti-referencias de PRODUCT.md.
 */
export function DiagnosticStep({ onDone }: { onDone(results: DiagnosticAnswer[], words: Word[]): void }) {
  const { colors } = useTheme();
  const [words, setWords] = useState<Word[] | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<DiagnosticAnswer[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const baseSize = Math.floor(SAMPLE_SIZE / DIAGNOSTIC_LEVELS.length);
      const remainder = SAMPLE_SIZE % DIAGNOSTIC_LEVELS.length;
      const pages = await Promise.all(
        DIAGNOSTIC_LEVELS.map((level, levelIndex) =>
          getData().words.getWords({
            level,
            page_size: baseSize + (levelIndex < remainder ? 1 : 0),
          }),
        ),
      );
      setWords(pages.flatMap(page => page.items ?? []).slice(0, SAMPLE_SIZE));
    } catch (caught) {
      setError(toUserMessage(caught));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function answer(known: boolean) {
    const current = words?.[index];
    if (!current) return;

    const next = [...answers, { word_id: current.id, known }];
    setAnswers(next);

    if (index + 1 >= (words?.length ?? 0)) {
      onDone(next, words ?? []);
      return;
    }

    setIndex(index + 1);
  }

  if (error) {
    return (
      <View style={styles.container}>
        <ErrorBanner message={error} onRetry={load} />
        <Button label="Saltar" variant="outline" onPress={() => onDone([], [])} />
      </View>
    );
  }

  if (!words) {
    return <ActivityIndicator />;
  }

  const current = words[index];

  return (
    <View style={styles.container}>
      <Text style={[styles.intro, { color: colors.textMuted }]}>
        {`¿Reconoces esta palabra? ${index + 1} de ${words.length}`}
      </Text>

      <Card>
        <Text style={[styles.hanzi, { color: colors.text }]}>{current?.hanzi}</Text>
      </Card>

      <View style={styles.actions}>
        <Button label="No la sé" variant="outline" onPress={() => answer(false)} />
        <Button label="Ya la sé" onPress={() => answer(true)} />
      </View>

      <Button label="Saltar" variant="outline" onPress={() => onDone(answers, words)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: tokens.spacing.md },
  intro: { fontSize: tokens.fontSize.sm, textAlign: 'center' },
  hanzi: { fontSize: tokens.fontSize.hanzi, fontWeight: '800', textAlign: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: tokens.spacing.md },
});
