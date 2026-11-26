import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ExercisePrompt } from '@hanyu/data';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import type { ExerciseRendererProps } from './types';

type Prompt = Extract<ExercisePrompt, { kind: 'matching' }>;

export function MatchingExercise({
  prompt,
  value,
  disabled,
  revealed = false,
  onChange,
}: ExerciseRendererProps<Prompt>) {
  const { colors } = useTheme();
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const matches = value.kind === 'matching' ? value.pairs : {};

  // Reverse lookup: right string -> left string
  const rightToLeft = useMemo(() => {
    const reverse: Record<string, string> = {};
    for (const [left, right] of Object.entries(matches)) {
      reverse[right] = left;
    }
    return reverse;
  }, [matches]);

  // La columna derecha se baraja de forma determinista a partir del propio
  // contenido para que el orden no cambie entre renderizados y ningún
  // significado quede en la posición original cuando las etiquetas son distintas.
  // Número de cada pareja hecha, el mismo a los dos lados, para ver qué va con
  // qué sin decir si está bien. Sólo al comprobar (revealed) se marca cada una.
  const pairNumber = useMemo(() => {
    const numbers: Record<string, number> = {};
    let next = 1;
    for (const pair of prompt.pairs) {
      if (matches[pair.left]) {
        numbers[pair.left] = next;
        next += 1;
      }
    }
    return numbers;
  }, [prompt.pairs, matches]);
  const correctRight = useMemo(
    () => Object.fromEntries(prompt.pairs.map((pair) => [pair.left, pair.right])),
    [prompt.pairs],
  );
  const isRightPairCorrect = (right: string) => {
    const left = rightToLeft[right];
    return Boolean(left) && correctRight[left] === right;
  };

  const rightColumn = useMemo(() => {
    const rights = prompt.pairs.map((pair) => pair.right);
    if (rights.length < 2) {
      return rights;
    }

    const offset = (hashString(rights.join('\u0000')) >>> 0) % (rights.length - 1) + 1;
    return rights.map((_, index) => rights[(index + offset) % rights.length]);
  }, [prompt.pairs]);

  const pairUp = (left: string, right: string) => {
    const nextPairs: Record<string, string> = {};
    for (const [k, v] of Object.entries(matches)) {
      if (k !== left && v !== right) {
        nextPairs[k] = v;
      }
    }
    nextPairs[left] = right;
    onChange({ kind: 'matching', pairs: nextPairs });
    setSelectedLeft(null);
    setSelectedRight(null);
  };

  const handlePressLeft = (left: string) => {
    if (disabled) return;

    if (selectedRight) {
      pairUp(left, selectedRight);
      return;
    }

    if (selectedLeft === left) {
      setSelectedLeft(null);
      return;
    }

    if (matches[left]) {
      const nextPairs = { ...matches };
      delete nextPairs[left];
      onChange({ kind: 'matching', pairs: nextPairs });
      setSelectedLeft(null);
      setSelectedRight(null);
      return;
    }

    setSelectedLeft(left);
    setSelectedRight(null);
  };

  const handlePressRight = (right: string) => {
    if (disabled) return;

    if (selectedLeft) {
      pairUp(selectedLeft, right);
      return;
    }

    if (selectedRight === right) {
      setSelectedRight(null);
      return;
    }

    const matchedLeft = rightToLeft[right];
    if (matchedLeft) {
      const nextPairs = { ...matches };
      delete nextPairs[matchedLeft];
      onChange({ kind: 'matching', pairs: nextPairs });
      setSelectedLeft(null);
      setSelectedRight(null);
      return;
    }

    setSelectedRight(right);
    setSelectedLeft(null);
  };

  return (
    <View style={styles.container}>
      <Text style={{ color: colors.textMuted }}>Elige una palabra en chino y luego su significado</Text>
      <View style={styles.columns}>
        <View style={styles.column}>
          {prompt.pairs.map((pair) => {
            const isSelected = selectedLeft === pair.left;
            const isMatched = Boolean(matches[pair.left]);
            const isCorrect = matches[pair.left] === pair.right;
            const border = isSelected
              ? colors.vermilion
              : revealed
                ? isCorrect ? colors.success : colors.vermilion
                : isMatched
                  ? colors.text
                  : colors.border;
            const borderWidth = isSelected || isMatched ? 2 : 1;

            return (
              <Pressable
                key={pair.left}
                accessibilityRole="button"
                accessibilityLabel={`Elegir ${pair.left}`}
                accessibilityState={{ selected: isSelected, disabled: Boolean(disabled) }}
                disabled={disabled}
                onPress={() => handlePressLeft(pair.left)}
                style={[
                  styles.item,
                  {
                    borderColor: border,
                    borderWidth,
                    backgroundColor: colors.surface,
                    opacity: disabled ? 0.6 : 1,
                  },
                ]}
              >
                <View style={styles.itemContent}>
                  <View style={styles.itemCopy}>
                    <Text style={[styles.itemText, { color: colors.text }]}>{pair.left}</Text>
                    {revealed && !isCorrect ? (
                      <Text style={[styles.correction, { color: colors.success }]}>{`→ ${pair.right}`}</Text>
                    ) : null}
                  </View>
                  <PairMark
                    revealed={revealed}
                    correct={isCorrect}
                    number={pairNumber[pair.left]}
                  />
                </View>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.column}>
          {rightColumn.map((right) => {
            const isSelected = selectedRight === right;
            const isMatched = Boolean(rightToLeft[right]);
            const border = isSelected
              ? colors.vermilion
              : revealed
                ? isRightPairCorrect(right) ? colors.success : colors.border
                : isMatched
                  ? colors.text
                  : colors.border;
            const borderWidth = isSelected || isMatched ? 2 : 1;

            return (
              <Pressable
                key={right}
                accessibilityRole="button"
                accessibilityLabel={`Emparejar con ${right}`}
                accessibilityState={{ selected: isSelected, disabled: Boolean(disabled) }}
                disabled={disabled}
                onPress={() => handlePressRight(right)}
                style={[
                  styles.item,
                  {
                    borderColor: border,
                    borderWidth,
                    backgroundColor: colors.surface,
                    opacity: disabled ? 0.6 : 1,
                  },
                ]}
              >
                <View style={styles.itemContent}>
                  <Text style={[styles.itemText, { color: colors.text }]}>{right}</Text>
                  {!revealed && isMatched ? (
                    <PairMark revealed={false} correct={false} number={pairNumber[rightToLeft[right]]} />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

function PairMark({ revealed, correct, number }: { revealed: boolean; correct: boolean; number?: number }) {
  const { colors } = useTheme();
  if (revealed) {
    return (
      <Text style={[styles.badge, { color: correct ? colors.success : colors.vermilion }]}>
        {correct ? '✓' : '✗'}
      </Text>
    );
  }
  if (number === undefined) return null;
  return (
    <View style={[styles.pairNumber, { borderColor: colors.text }]}>
      <Text style={[styles.pairNumberText, { color: colors.text }]}>{String(number)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: tokens.spacing.md },
  columns: { flexDirection: 'row', gap: tokens.spacing.md },
  column: { flex: 1, gap: tokens.spacing.sm },
  item: {
    borderRadius: tokens.radius.md,
    padding: tokens.spacing.md,
    justifyContent: 'center',
    minHeight: 48,
  },
  itemContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacing.xs,
  },
  itemCopy: { flexShrink: 1, gap: 2 },
  itemText: {
    fontSize: tokens.fontSize.md,
    flexShrink: 1,
  },
  correction: { fontSize: tokens.fontSize.sm, fontWeight: '600' },
  pairNumber: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pairNumberText: { fontSize: tokens.fontSize.xs, fontWeight: '700' },
  badge: {
    fontSize: tokens.fontSize.md,
    fontWeight: 'bold',
  },
});

function hashString(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0;
  }
  return hash;
}
