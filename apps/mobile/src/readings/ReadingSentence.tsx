import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ReadingToken } from '@hanyu/data';
import { tokens as t } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

export interface Sentence {
  zh: string;
  pinyin: string;
  es: string;
  tokens: ReadingToken[];
}

interface Props {
  sentence: Sentence;
  showPinyin: boolean;
  onSelectToken(token: ReadingToken): void;
  onPlay?(): void;
  onSentenceRead?(): void;
  active?: boolean;
  testID?: string;
}

export function ReadingSentence({
  sentence,
  showPinyin,
  onSelectToken,
  onPlay,
  onSentenceRead,
  active = false,
  testID,
}: Props) {
  const { colors } = useTheme();
  const [translated, setTranslated] = useState(false);
  const sentenceTokens = sentence.tokens ?? [];

  return (
    <View
      testID={testID}
      accessibilityState={{ selected: active }}
      style={styles.sentence}
    >
      <View style={styles.line}>
        {groupTokens(sentenceTokens).map(group => (
          // Cada grupo es una palabra con la puntuación que la rodea: así un
          // «。» o un «”» nunca empieza línea solo.
          <View key={group.word?.id ?? group.before[0]?.id} testID={group.word ? `token-group-${group.word.id}` : undefined} style={styles.group}>
            {group.before.map(punct => (
              <Text key={punct.id} style={[styles.token, { color: colors.text }]}>{punct.text}</Text>
            ))}
            {group.word ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={group.word.text}
                accessibilityHint={isUnknown(group.word) ? 'Esta palabra no está en tus tarjetas.' : undefined}
                onPress={() => onSelectToken(group.word!)}
              >
                {/* Sin subrayado: en chino cae encima de la parte baja del carácter,
                    y «no está en tus tarjetas» es el estado normal de casi todo el
                    texto para quien empieza. Lo dice el lector de pantalla. */}
                <Text style={[styles.token, { color: colorForToken(group.word, colors) }]}>
                  {group.word.text}
                </Text>
              </Pressable>
            ) : null}
            {group.after.map(punct => (
              <Text key={punct.id} style={[styles.token, { color: colors.text }]}>{punct.text}</Text>
            ))}
          </View>
        ))}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Traducir la frase"
        accessibilityState={{ selected: translated }}
        onPress={() => {
          onSentenceRead?.();
          setTranslated(value => !value);
        }}
      >
        <Text style={[styles.translate, { color: colors.textMuted }]}>Traducir</Text>
      </Pressable>

      {onPlay ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Leer desde aquí: ${sentence.zh}`}
          onPress={onPlay}
        >
          <Text style={[styles.play, { color: colors.vermilion }]}>Leer desde aquí</Text>
        </Pressable>
      ) : null}

      {showPinyin ? (
        <Text style={[styles.pinyin, { color: colors.textMuted }]}>{sentence.pinyin}</Text>
      ) : null}
      {translated ? (
        <Text style={[styles.translation, { color: colors.textMuted }]}>{sentence.es}</Text>
      ) : null}
    </View>
  );
}

const OPENING_PUNCTUATION = new Set(['“', '‘', '「', '『', '《', '〈', '（', '(', '【', '[']);

interface TokenGroup {
  before: ReadingToken[];
  word: ReadingToken | null;
  after: ReadingToken[];
}

/**
 * Agrupa cada palabra con la puntuación que va pegada a ella: la de apertura
 * («“», «《», «（») con la palabra siguiente y la de cierre («。», «，», «”») con
 * la anterior. Una puntuación sin palabra cerca forma un grupo propio.
 */
export function groupTokens(tokens: ReadingToken[]): TokenGroup[] {
  const groups: TokenGroup[] = [];
  let pendingOpening: ReadingToken[] = [];
  for (const token of tokens) {
    if (token.type === 'punctuation') {
      const last = groups[groups.length - 1];
      if (OPENING_PUNCTUATION.has(token.text) || !last) {
        pendingOpening.push(token);
      } else {
        last.after.push(token);
      }
      continue;
    }
    groups.push({ before: pendingOpening, word: token, after: [] });
    pendingOpening = [];
  }
  if (pendingOpening.length > 0) groups.push({ before: pendingOpening, word: null, after: [] });
  return groups;
}

function isUnknown(token: ReadingToken) {
  return token.status === 'unknown' || token.type === 'unknown';
}

function colorForToken(
  token: ReadingToken,
  colors: ReturnType<typeof useTheme>['colors'],
) {
  switch (token.status) {
    case 'known':
      return colors.textMuted;
    case 'learning':
      return colors.gold;
    case 'target':
      return colors.vermilion;
    case 'unknown':
      return colors.text;
    default:
      return token.type === 'unknown' ? colors.text : colors.vermilion;
  }
}

const styles = StyleSheet.create({
  sentence: { marginBottom: t.spacing.md },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start' },
  group: { flexDirection: 'row', alignItems: 'flex-start', marginRight: t.spacing.xs, marginBottom: 2 },
  token: { fontSize: t.fontSize.xl, lineHeight: 40 },
  translate: { fontSize: t.fontSize.xs, marginTop: t.spacing.xs, fontWeight: '700' },
  play: { fontSize: t.fontSize.xs, marginTop: t.spacing.xs, fontWeight: '700' },
  pinyin: { fontSize: t.fontSize.xs, marginTop: 2 },
  translation: { fontSize: t.fontSize.md, lineHeight: 22, marginTop: t.spacing.xs },
});
