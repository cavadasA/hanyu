import { Pressable, StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

/**
 * «‹ Práctica»: sube al índice de la sección. Las pilas de Práctica y Biblioteca
 * no tienen cabecera nativa, y sin este enlace sólo se subía con el gesto o
 * tocando otra vez la pestaña (UX-06). Va donde antes estaba el antetítulo con
 * el nombre de la sección.
 *
 * dismissTo y no back: sube siempre al índice de la sección, aunque se entrara
 * desde otra pantalla (Hoy, una lectura, Palabras).
 */
export function BackLink({ label, href }: { label: string; href: Href }) {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Volver a ${label}`}
      hitSlop={12}
      onPress={() => router.dismissTo(href)}
      style={styles.link}
    >
      <Ionicons name="chevron-back" size={18} color={colors.vermilion} />
      <Text style={[styles.label, { color: colors.vermilion }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 2,
    minHeight: 44,
    marginLeft: -4,
  },
  label: { fontSize: tokens.fontSize.sm, fontWeight: '700' },
});
