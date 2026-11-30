import { Pressable, StyleSheet, Text, View } from 'react-native';
import { pinyin as toPinyin } from 'pinyin-pro';
import type { ReadingToken } from '@hanyu/data';
import { tokens as t } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import type { PinyinMode, TranslationMode } from './readerSettings';

export interface Sentence {
  zh: string;
  pinyin: string;
  es: string;
  tokens: ReadingToken[];
}

export interface SentenceDisplay {
  pinyin: PinyinMode;
  translation: TranslationMode;
  colorize: boolean;
  textScale: number;
}

export const DEFAULT_DISPLAY: SentenceDisplay = { pinyin: 'off', translation: 'tap', colorize: true, textScale: 1 };

interface Props {
  sentence: Sentence;
  display?: Partial<SentenceDisplay>;
  onSelectToken(token: ReadingToken): void;
  /** La frase suena ahora. */
  active?: boolean;
  /** La frase se ha mantenido pulsada: enseña su traducción y sus acciones. */
  selected?: boolean;
  onLongPress?(): void;
  onListen?(): void;
  onPlayFrom?(): void;
  onCloseActions?(): void;
  testID?: string;
}

/**
 * Una frase del lector. Sin botones debajo: mantenerla pulsada la selecciona y
 * enseña su traducción con «Escuchar» y «Seguir desde aquí». El pinyin, si se
 * pide, va encima de cada palabra y no en una línea suelta.
 */
export function ReadingSentence({
  sentence,
  display: displayProp,
  onSelectToken,
  active = false,
  selected = false,
  onLongPress,
  onListen,
  onPlayFrom,
  onCloseActions,
  testID,
}: Props) {
  const { colors } = useTheme();
  const display = { ...DEFAULT_DISPLAY, ...displayProp };
  const sentenceTokens = sentence.tokens ?? [];
  const fontSize = Math.round(t.fontSize.xl * display.textScale);
  const lineHeight = Math.round(fontSize * 1.45);
  const glyph = { fontSize, lineHeight };
  const showsPinyin = display.pinyin !== 'off';
  const highlighted = active || selected;

  const glyphs = (token: ReadingToken, color: string) => (
    <Text style={[styles.token, glyph, { color }]}>{token.text}</Text>
  );
  const ruby = (token: ReadingToken | null) => {
    if (!showsPinyin) return null;
    const reading = token && pinyinShown(token, display.pinyin) ? tokenPinyin(token) : '';
    return (
      <Text style={[styles.ruby, { color: colors.textMuted }]} numberOfLines={1}>
        {reading || ' '}
      </Text>
    );
  };

  return (
    <Pressable
      testID={testID}
      accessibilityState={{ selected: highlighted }}
      onLongPress={onLongPress}
      style={[styles.sentence, highlighted ? { backgroundColor: colors.vermilionSoft } : null]}
    >
      <View style={styles.line}>
        {groupTokens(sentenceTokens).map(group => (
          // Cada grupo es una palabra con la puntuación que la rodea: así un
          // «。» o un «”» nunca empieza línea solo.
          <View key={group.word?.id ?? group.before[0]?.id} testID={group.word ? `token-group-${group.word.id}` : undefined} style={styles.group}>
            {group.before.map(punct => (
              <View key={punct.id}>
                {ruby(null)}
                {glyphs(punct, colors.text)}
              </View>
            ))}
            {group.word ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={group.word.text}
                accessibilityHint={isUnknown(group.word) ? 'Esta palabra no está en tus tarjetas.' : undefined}
                onPress={() => onSelectToken(group.word!)}
                onLongPress={onLongPress}
                style={styles.word}
              >
                {ruby(group.word)}
                {/* Sin subrayado: en chino cae encima de la parte baja del carácter,
                    y «no está en tus tarjetas» es el estado normal de casi todo el
                    texto para quien empieza. Lo dice el lector de pantalla. */}
                {glyphs(group.word, display.colorize ? colorForToken(group.word, colors) : colors.text)}
              </Pressable>
            ) : null}
            {group.after.map(punct => (
              <View key={punct.id}>
                {ruby(null)}
                {glyphs(punct, colors.text)}
              </View>
            ))}
          </View>
        ))}
      </View>

      {display.translation === 'always' || selected ? (
        <Text style={[styles.translation, { color: colors.textMuted }]}>{sentence.es}</Text>
      ) : null}

      {selected ? (
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            onPress={onListen}
            style={[styles.action, { backgroundColor: colors.vermilion }]}
          >
            <Text style={[styles.actionText, { color: colors.onAccent }]}>Escuchar</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={onPlayFrom}
            style={[styles.action, styles.actionSecondary, { borderColor: colors.border, backgroundColor: colors.bg }]}
          >
            <Text style={[styles.actionText, { color: colors.text }]}>Seguir desde aquí</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar las opciones de la frase"
            onPress={onCloseActions}
            style={[styles.close, { borderColor: colors.border, backgroundColor: colors.bg }]}
          >
            <Text style={[styles.actionText, { color: colors.text }]}>✕</Text>
          </Pressable>
        </View>
      ) : null}
    </Pressable>
  );
}

/** «new»: pinyin sólo en lo que no conoces todavía. */
function pinyinShown(token: ReadingToken, mode: PinyinMode) {
  if (mode === 'all') return true;
  if (mode === 'new') return token.status !== 'known';
  return false;
}

/**
 * El pinyin de la acepción que la build resolvió para esta frase; sin palabra
 * del diccionario (un nombre propio), el que da pinyin-pro.
 */
export function tokenPinyin(token: ReadingToken): string {
  const sense = token.senses?.[0] ?? token.word;
  if (sense?.pinyin) return sense.pinyin;
  return toPinyin(token.text, { toneType: 'symbol' }).replace(/\s+/g, '');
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
      // Lo que ya conoces se lee en negro: en gris parecía texto desactivado.
      return colors.text;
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
  sentence: {
    marginHorizontal: -t.spacing.sm,
    paddingHorizontal: t.spacing.sm,
    paddingVertical: t.spacing.xs,
    borderRadius: t.radius.md,
  },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' },
  group: { flexDirection: 'row', alignItems: 'flex-end', marginRight: 3 },
  word: { alignItems: 'center' },
  token: { letterSpacing: 0.5 },
  ruby: { fontSize: 11, lineHeight: 14, textAlign: 'center' },
  translation: { fontSize: t.fontSize.md, lineHeight: 22, marginTop: t.spacing.xs },
  actions: { flexDirection: 'row', gap: t.spacing.sm, marginTop: t.spacing.sm },
  action: { flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  actionSecondary: { borderWidth: 1 },
  actionText: { fontSize: t.fontSize.sm, fontWeight: '600' },
  close: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
