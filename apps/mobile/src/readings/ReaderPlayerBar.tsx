import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { formatRate, type ReaderRate } from './readerSettings';

/**
 * La barra de audio fija abajo del lector: frase anterior, reproducir o pausar,
 * frase siguiente y velocidad, con el progreso por frases. Sustituye a la fila
 * de botones que había encima del texto (Reproducir, 0.75x, 1x, 1.25x…).
 */
export function ReaderPlayerBar({
  playing,
  index,
  total,
  rate,
  resumeFrom,
  bottomInset,
  onPlay,
  onPause,
  onPrev,
  onNext,
  onCycleRate,
}: {
  playing: boolean;
  /** La frase que suena o la última leída (base 0). */
  index: number;
  total: number;
  rate: ReaderRate;
  /** Si hay una lectura a medias, el botón principal sigue desde esa frase. */
  resumeFrom: number | null;
  bottomInset: number;
  onPlay(): void;
  onPause(): void;
  onPrev(): void;
  onNext(): void;
  onCycleRate(): void;
}) {
  const { colors } = useTheme();
  const current = Math.min(Math.max(index, 0), Math.max(total - 1, 0));
  const fraction = total > 0 ? (current + (playing ? 1 : 0)) / total : 0;
  const playLabel = playing
    ? 'Pausar'
    : resumeFrom !== null
      ? `Continuar desde la frase ${resumeFrom + 1}`
      : 'Escuchar la lectura';

  return (
    <View
      testID="reader-player"
      style={[
        styles.bar,
        { backgroundColor: colors.bg, borderColor: colors.border, bottom: bottomInset + tokens.spacing.sm },
      ]}
    >
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <View style={[styles.fill, { backgroundColor: colors.vermilion, width: `${Math.round(fraction * 100)}%` }]} />
      </View>
      <View style={styles.row}>
        <Text style={[styles.counter, { color: colors.textMuted }]}>{`Frase ${current + 1}/${total}`}</Text>
        <View style={styles.controls}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Frase anterior"
            onPress={onPrev}
            disabled={current <= 0}
            style={[styles.iconButton, { opacity: current <= 0 ? 0.35 : 1 }]}
          >
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={colors.text} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M19 20L9 12l10-8v16z" />
              <Path d="M5 19V5" />
            </Svg>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playLabel}
            onPress={playing ? onPause : onPlay}
            style={[styles.play, { backgroundColor: colors.vermilion }]}
          >
            {playing ? (
              <Svg width={22} height={22} viewBox="0 0 24 24" fill={colors.onAccent}>
                <Rect x={6} y={5} width={4} height={14} rx={1} />
                <Rect x={14} y={5} width={4} height={14} rx={1} />
              </Svg>
            ) : (
              <Svg width={24} height={24} viewBox="0 0 24 24" fill={colors.onAccent}>
                <Path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
              </Svg>
            )}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Frase siguiente"
            onPress={onNext}
            disabled={current >= total - 1}
            style={[styles.iconButton, { opacity: current >= total - 1 ? 0.35 : 1 }]}
          >
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={colors.text} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M5 4l10 8-10 8V4z" />
              <Path d="M19 5v14" />
            </Svg>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Velocidad ${formatRate(rate)}. Toca para cambiarla`}
          onPress={onCycleRate}
          style={[
            styles.rate,
            rate === 1
              ? { borderColor: colors.border }
              : { borderColor: colors.vermilion, backgroundColor: colors.vermilionSoft },
          ]}
        >
          <Text style={[styles.rateText, { color: rate === 1 ? colors.text : colors.vermilion }]}>{formatRate(rate)}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: tokens.spacing.md,
    right: tokens.spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 28,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 6,
    shadowColor: '#111827',
    shadowOpacity: 0.1,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  counter: { width: 72, fontSize: 13, fontVariant: ['tabular-nums'] },
  controls: { flexDirection: 'row', alignItems: 'center', gap: tokens.spacing.sm },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  play: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  rate: { width: 72, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  rateText: { fontSize: 14, fontWeight: '700' },
});
