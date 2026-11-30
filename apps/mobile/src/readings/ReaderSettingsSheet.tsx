import { Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Segmented } from '../ui/Segmented';
import {
  formatRate,
  READER_RATES,
  TEXT_SCALES,
  type PinyinMode,
  type ReaderRate,
  type ReaderSettings,
  type TranslationMode,
} from './readerSettings';

const PINYIN_OPTIONS: { value: PinyinMode; label: string }[] = [
  { value: 'off', label: 'No' },
  { value: 'new', label: 'Palabras nuevas' },
  { value: 'all', label: 'Todo' },
];

const TRANSLATION_OPTIONS: { value: TranslationMode; label: string }[] = [
  { value: 'tap', label: 'Al pulsar la frase' },
  { value: 'always', label: 'Siempre visible' },
];

const RATE_OPTIONS = READER_RATES.map(rate => ({ value: String(rate), label: formatRate(rate) }));

/** La hoja «Aa»: todo lo que cambia cómo se ve y se oye la lectura, en un sitio. */
export function ReaderSettingsSheet({
  visible,
  settings,
  onChange,
  onClose,
}: {
  visible: boolean;
  settings: ReaderSettings;
  onChange(patch: Partial<ReaderSettings>): void;
  onClose(): void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const scaleIndex = TEXT_SCALES.indexOf(settings.textScale);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} testID="reader-settings">
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          accessibilityRole="button"
          accessibilityLabel="Cerrar los ajustes de lectura"
          onPress={onClose}
        />
        <View style={[styles.sheet, { backgroundColor: colors.bg, paddingBottom: insets.bottom + tokens.spacing.lg }]}>
          <View style={[styles.grabber, { backgroundColor: colors.border }]} />
          <View style={styles.header}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Lectura</Text>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={12}>
              <Text style={[styles.done, { color: colors.vermilion }]}>Hecho</Text>
            </Pressable>
          </View>

          <Text style={[styles.label, { color: colors.textMuted }]}>Pinyin</Text>
          <Segmented options={PINYIN_OPTIONS} value={settings.pinyin} onChange={pinyin => onChange({ pinyin })} />

          <Text style={[styles.label, { color: colors.textMuted }]}>Traducción de cada frase</Text>
          <Segmented
            options={TRANSLATION_OPTIONS}
            value={settings.translation}
            onChange={translation => onChange({ translation })}
          />

          <Text style={[styles.label, { color: colors.textMuted }]}>Velocidad de la voz</Text>
          <Segmented
            options={RATE_OPTIONS}
            value={String(settings.rate)}
            onChange={rate => onChange({ rate: Number(rate) as ReaderRate })}
          />

          <Text style={[styles.label, { color: colors.textMuted }]}>Tamaño del texto</Text>
          <View style={styles.sizeRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Texto más pequeño"
              accessibilityState={{ disabled: scaleIndex <= 0 }}
              disabled={scaleIndex <= 0}
              onPress={() => onChange({ textScale: TEXT_SCALES[Math.max(0, scaleIndex - 1)] })}
              style={[styles.sizeButton, { borderColor: colors.border, opacity: scaleIndex <= 0 ? 0.4 : 1 }]}
            >
              <Text style={[styles.sizeSmall, { color: colors.text }]}>字</Text>
            </Pressable>
            <View style={styles.sizeDots} accessibilityLabel={`Tamaño ${scaleIndex + 1} de ${TEXT_SCALES.length}`}>
              {TEXT_SCALES.map((scale, index) => (
                <View
                  key={scale}
                  style={[styles.dot, { backgroundColor: index <= scaleIndex ? colors.vermilion : colors.border }]}
                />
              ))}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Texto más grande"
              accessibilityState={{ disabled: scaleIndex >= TEXT_SCALES.length - 1 }}
              disabled={scaleIndex >= TEXT_SCALES.length - 1}
              onPress={() => onChange({ textScale: TEXT_SCALES[Math.min(TEXT_SCALES.length - 1, scaleIndex + 1)] })}
              style={[styles.sizeButton, { borderColor: colors.border, opacity: scaleIndex >= TEXT_SCALES.length - 1 ? 0.4 : 1 }]}
            >
              <Text style={[styles.sizeLarge, { color: colors.text }]}>字</Text>
            </Pressable>
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={[styles.switchTitle, { color: colors.text }]}>Colorear palabras</Text>
              <Text style={[styles.switchHint, { color: colors.textMuted }]}>
                Rojo: la palabra que estudias hoy · Ámbar: las que estás aprendiendo
              </Text>
            </View>
            <Switch
              accessibilityLabel="Colorear palabras"
              value={settings.colorize}
              onValueChange={colorize => onChange({ colorize })}
              trackColor={{ true: colors.vermilion, false: colors.border }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(17, 24, 39, 0.38)' },
  sheet: {
    borderTopLeftRadius: tokens.radius.xl,
    borderTopRightRadius: tokens.radius.xl,
    paddingHorizontal: tokens.spacing.lg,
    paddingTop: tokens.spacing.sm,
    gap: tokens.spacing.sm,
  },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginBottom: tokens.spacing.xs },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: tokens.spacing.xs },
  title: { fontSize: tokens.fontSize.lg, fontWeight: '700' },
  done: { fontSize: tokens.fontSize.md, fontWeight: '600' },
  label: { fontSize: 13, fontWeight: '600', marginTop: tokens.spacing.sm },
  sizeRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.spacing.md },
  sizeButton: {
    width: 48,
    height: 44,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sizeSmall: { fontSize: 15 },
  sizeLarge: { fontSize: 24 },
  sizeDots: { flex: 1, flexDirection: 'row', gap: 6 },
  dot: { flex: 1, height: 6, borderRadius: 3 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.spacing.md, marginTop: tokens.spacing.md },
  switchText: { flex: 1, gap: 2 },
  switchTitle: { fontSize: 15, fontWeight: '600' },
  switchHint: { fontSize: 13 },
});
