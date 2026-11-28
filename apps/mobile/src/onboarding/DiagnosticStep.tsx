import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { toUserMessage, type HskLevel, type Word } from '@hanyu/data';
import {
  DIAGNOSTIC_WORDS_PER_LEVEL,
  diagnosticPositions,
  nextDiagnosticLevel,
  type DiagnosticLevelAnswer,
} from '@hanyu/domain';
import { getData } from '../lib/data';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ErrorBanner } from '../ui/ErrorBanner';
import { OFFERED_LEVELS } from './placement';

/** Niveles del diagnóstico (Plan 16): los que la app ofrece, de HSK 1 a 3. */
export const DIAGNOSTIC_LEVELS: readonly number[] = OFFERED_LEVELS;

export type DiagnosticAnswer = { word_id: number; known: boolean };

/**
 * Seis palabras de la lista de frecuencia del nivel, repartidas por toda ella:
 * sólo las más frecuentes las reconoce casi cualquiera.
 */
async function sampleLevel(level: number): Promise<Word[]> {
  const words = getData().words;
  const first = await words.getWords({ level: level as HskLevel, page: 1, page_size: 1 });
  const positions = diagnosticPositions(Number(first.total) || 0, DIAGNOSTIC_WORDS_PER_LEVEL);
  const pages = await Promise.all(
    positions.map((position) => words.getWords({ level: level as HskLevel, page: position + 1, page_size: 1 })),
  );
  return pages.flatMap((page) => page.items ?? []).slice(0, DIAGNOSTIC_WORDS_PER_LEVEL);
}

/**
 * Diagnóstico adaptativo de HSK 1 a 3 (Plan 16): seis palabras por nivel,
 * «Ya la sé» o «No la sé». Quien supera un nivel pasa al siguiente; quien no,
 * termina ahí. Lo reconocido no se enseña como nuevo. Siempre se puede saltar:
 * obligar a un cuestionario antes del primer valor es una de las
 * anti-referencias de PRODUCT.md.
 */
export function DiagnosticStep({ onDone }: { onDone(results: DiagnosticAnswer[], words: Word[]): void }) {
  const { colors } = useTheme();
  const [level, setLevel] = useState<number>(DIAGNOSTIC_LEVELS[0]);
  const [queue, setQueue] = useState<Word[] | null>(null);
  const [seen, setSeen] = useState<Word[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<DiagnosticAnswer[]>([]);
  const [levelAnswers, setLevelAnswers] = useState<DiagnosticLevelAnswer[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(async (target: number) => {
    setError('');
    setQueue(null);
    try {
      const sample = await sampleLevel(target);
      setLevel(target);
      setIndex(0);
      setQueue(sample);
      setSeen((previous) => [...previous, ...sample]);
    } catch (caught) {
      setError(toUserMessage(caught));
    }
  }, []);

  useEffect(() => {
    void load(DIAGNOSTIC_LEVELS[0]);
  }, [load]);

  function answer(known: boolean) {
    const current = queue?.[index];
    if (!queue || !current) return;

    const nextAnswers = [...answers, { word_id: current.id, known }];
    const nextLevelAnswers = [...levelAnswers, { level, known }];
    setAnswers(nextAnswers);
    setLevelAnswers(nextLevelAnswers);

    // El dominio dice si seguir con este nivel, pasar al siguiente o terminar:
    // en cuanto el nivel ya no se puede superar, se termina sin agotar las seis.
    const next = nextDiagnosticLevel(nextLevelAnswers, DIAGNOSTIC_LEVELS);
    if (next === level && index + 1 < queue.length) {
      setIndex(index + 1);
      return;
    }

    // Terminar; también si un nivel trae menos de seis palabras.
    if (next === null || next === level) {
      onDone(nextAnswers, seen);
      return;
    }
    void load(next);
  }

  if (error) {
    return (
      <View style={styles.container}>
        <ErrorBanner message={error} onRetry={() => void load(level)} />
        <Button label="Saltar" variant="outline" onPress={() => onDone(answers, seen)} />
      </View>
    );
  }

  if (!queue) {
    return <ActivityIndicator />;
  }

  const current = queue[index];

  return (
    <View style={styles.container}>
      <Text style={[styles.intro, { color: colors.textMuted }]}>
        {`¿Reconoces esta palabra? HSK ${level} · ${index + 1} de ${queue.length}`}
      </Text>

      <Card>
        <Text style={[styles.hanzi, { color: colors.text }]}>{current?.hanzi}</Text>
      </Card>

      <View style={styles.actions}>
        <Button label="No la sé" variant="outline" onPress={() => answer(false)} />
        <Button label="Ya la sé" onPress={() => answer(true)} />
      </View>

      <Button label="Saltar" variant="outline" onPress={() => onDone(answers, seen)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: tokens.spacing.md },
  intro: { fontSize: tokens.fontSize.sm, textAlign: 'center' },
  hanzi: { fontSize: tokens.fontSize.hanzi, fontWeight: '800', textAlign: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: tokens.spacing.md },
});
