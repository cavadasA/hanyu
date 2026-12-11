import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useStudyGoal } from '../lib/useStudyGoal';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { HubTile } from '../ui/HubTile';
import { Screen } from '../ui/Screen';

export function PracticeHomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  // Para quien sólo aprende, el simulacro no es lo primero: va al final.
  const learning = useStudyGoal() === 'learn';

  const exam = (
    <HubTile
      icon="timer-outline"
      title="Simulacro"
      description="El examen HSK 1, 2 o 3 entero con el formato 3.0, con tiempo"
      actionLabel="Hacer un simulacro"
      onPress={() => router.push('/exam/next')}
    />
  );

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={[styles.heading, { color: colors.text }]}>Práctica</Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
          Simulacros, ejercicios y lecturas graduadas
        </Text>
      </View>

      {learning ? null : exam}

      <HubTile
        icon="create-outline"
        title="Ejercicios"
        description="Cinco tipos de ejercicio"
        actionLabel="Ejercicios"
        onPress={() => router.push('/practice/exercises')}
      />

      <HubTile
        icon="reader-outline"
        title="Lecturas"
        description="Lee y consulta las palabras"
        actionLabel="Lecturas"
        onPress={() => router.push('/practice/readings')}
      />

      <HubTile
        icon="alert-circle-outline"
        title="Cuaderno de errores"
        description="Practica las palabras que todavía fallas"
        actionLabel="Cuaderno de errores"
        onPress={() => router.push('/practice/mistakes')}
      />

      <HubTile
        icon="musical-notes-outline"
        title="Tonos"
        description="Escucha una palabra y di qué tonos tiene; al final, qué tonos confundes"
        actionLabel="Entrenar los tonos"
        onPress={() => router.push('/practice/tones')}
      />

      <HubTile
        icon="mic-outline"
        title="Expresión"
        description="Escribir caracteres, pronunciar y responder en situaciones"
        actionLabel="Expresión"
        onPress={() => router.push('/practice/expression')}
      />

      {learning ? exam : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: tokens.spacing.xs, marginBottom: tokens.spacing.sm },
  heading: { fontSize: tokens.fontSize.xl, fontWeight: '700' },
  subtitle: { fontSize: tokens.fontSize.sm },
});
