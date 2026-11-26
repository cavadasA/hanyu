import { Pressable, StyleSheet, Text } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { LegalScreen } from '../../src/legal/LegalScreen';
import { LEGAL_TEXTS, type LegalDoc } from '../../src/legal/texts';
import { tokens } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/ThemeProvider';
import { Screen } from '../../src/ui/Screen';

// Fuera de (app) y de (auth): se lee con o sin sesión (desde Tú y desde el registro).
export default function LegalRoute() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const router = useRouter();
  const { colors } = useTheme();

  if (!doc || !(doc in LEGAL_TEXTS)) return <Redirect href="/" />;

  return (
    <Screen>
      <Pressable
        accessibilityRole="button"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        style={styles.back}
      >
        <Text style={[styles.backText, { color: colors.vermilion }]}>Volver</Text>
      </Pressable>
      <LegalScreen doc={doc as LegalDoc} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', paddingVertical: tokens.spacing.sm },
  backText: { fontSize: tokens.fontSize.md, fontWeight: '700' },
});
