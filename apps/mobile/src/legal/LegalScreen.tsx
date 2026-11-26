import { StyleSheet, Text, View } from 'react-native';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { LEGAL_TEXTS, type LegalDoc } from './texts';

/** Quita la marca de negrita de Markdown: el texto se pinta tal cual. */
function plain(line: string) {
  return line.replace(/\*\*(.+?)\*\*/g, '$1');
}

/**
 * Pinta un texto legal de docs/legal: «# » título, «## » apartado, «- » viñeta,
 * «> » aviso y el resto como párrafos. No hace falta más Markdown.
 */
export function LegalScreen({ doc }: { doc: LegalDoc }) {
  const { colors } = useTheme();
  const blocks = LEGAL_TEXTS[doc].split('\n').filter((line) => line.trim() !== '');

  return (
    <View style={styles.container}>
      {blocks.map((line, index) => {
        if (line.startsWith('# ')) {
          return <Text key={index} style={[styles.title, { color: colors.text }]}>{plain(line.slice(2))}</Text>;
        }
        if (line.startsWith('## ')) {
          return <Text key={index} style={[styles.heading, { color: colors.text }]}>{plain(line.slice(3))}</Text>;
        }
        if (line.startsWith('> ')) {
          return (
            <View key={index} style={[styles.notice, { borderColor: colors.vermilion }]}>
              <Text style={[styles.body, { color: colors.text }]}>{plain(line.slice(2))}</Text>
            </View>
          );
        }
        if (line.startsWith('- ')) {
          return (
            <View key={index} style={styles.bullet}>
              <Text style={[styles.body, { color: colors.textMuted }]}>•</Text>
              <Text style={[styles.body, styles.bulletText, { color: colors.text }]}>{plain(line.slice(2))}</Text>
            </View>
          );
        }
        return <Text key={index} style={[styles.body, { color: colors.text }]}>{plain(line)}</Text>;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: tokens.spacing.sm, paddingBottom: tokens.spacing.xl },
  title: { fontSize: tokens.fontSize.xl, fontWeight: '800', marginBottom: tokens.spacing.sm },
  heading: { fontSize: tokens.fontSize.lg, fontWeight: '700', marginTop: tokens.spacing.md },
  body: { fontSize: tokens.fontSize.md, lineHeight: 22 },
  bullet: { flexDirection: 'row', gap: tokens.spacing.sm },
  bulletText: { flex: 1 },
  notice: { borderLeftWidth: 3, paddingLeft: tokens.spacing.md },
});
