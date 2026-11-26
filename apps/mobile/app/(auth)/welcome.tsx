import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { tokens } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/ThemeProvider';
import { AuthScaffold } from '../../src/ui/AuthScaffold';
import { Button } from '../../src/ui/Button';

const POINTS = [
  'Un plan de estudio para cada día, con repasos espaciados para no olvidar.',
  'Lecturas graduadas con audio y el significado de cada palabra en su frase.',
  'De cero o desde tu nivel, por niveles HSK 1, 2 y 3.',
  'Si preparas el examen HSK, simulacros con el formato 3.0, con tiempo y corrección.',
];

/** Primera pantalla de una instalación nueva: qué es la app, antes de pedir datos. */
export default function Welcome() {
  const { colors } = useTheme();
  const router = useRouter();

  return (
    <AuthScaffold title="Aprende chino en español">
      <View style={styles.points}>
        {POINTS.map((point) => (
          <View key={point} style={styles.point}>
            <View style={[styles.dot, { backgroundColor: colors.vermilion }]} />
            <Text style={[styles.pointText, { color: colors.text }]}>{point}</Text>
          </View>
        ))}
      </View>
      <View style={styles.actions}>
        <Button label="Empezar" onPress={() => router.push('/sign-up')} />
        <Button label="Ya tengo cuenta" variant="outline" onPress={() => router.push('/sign-in')} />
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  points: { gap: tokens.spacing.md, marginBottom: tokens.spacing.xl },
  point: { flexDirection: 'row', gap: tokens.spacing.sm, alignItems: 'flex-start' },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 8 },
  pointText: { flex: 1, fontSize: tokens.fontSize.md, lineHeight: 22 },
  actions: { gap: tokens.spacing.sm },
});
