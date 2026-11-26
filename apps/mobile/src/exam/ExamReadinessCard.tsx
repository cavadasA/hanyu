// Preparación para el examen en Progreso, por nivel: último simulacro completo, evolución
// y la parte que más arrastra. Un nivel sin simulacros completos (no repetidos) no sale, y
// sin ninguno no se muestra nada: ninguna métrica sin datos enseña un cero (regla del Plan 9).
import { StyleSheet, Text, View } from 'react-native';
import { examPartTitle, examReadiness } from '@hanyu/domain';
import { Card } from '../ui/Card';
import { useTheme } from '../theme/ThemeProvider';
import { useExamAttemptsByLevel } from './useExamAttemptsByLevel';

export function ExamReadinessCard() {
  const { colors } = useTheme();
  const { byLevel, failed } = useExamAttemptsByLevel();

  if (failed) {
    return <Text style={[styles.line, { color: colors.textMuted }]}>No se pudieron cargar tus simulacros.</Text>;
  }
  const levels = (byLevel ?? [])
    .map(({ level, attempts }) => ({ level, readiness: examReadiness(attempts) }))
    .filter(entry => entry.readiness !== null);
  if (levels.length === 0) return null;
  return (
    <Card>
      {levels.map(({ level, readiness }) => (
        <View key={level} style={styles.level}>
          <Text style={[styles.title, { color: colors.text }]}>{`Simulacro HSK ${level}: último ${readiness!.last_percent} %`}</Text>
          {readiness!.trend.length > 1 ? (
            <Text style={[styles.line, { color: colors.textMuted }]}>Evolución: {readiness!.trend.map(value => `${value} %`).join(' → ')}</Text>
          ) : null}
          {readiness!.weakest_part ? (
            <Text style={[styles.line, { color: colors.vermilion }]}>Parte más floja: {examPartTitle(readiness!.weakest_part)}</Text>
          ) : null}
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  level: { gap: 2, marginBottom: 8 },
  title: { fontSize: 17, fontWeight: '700' },
  line: { fontSize: 14, marginTop: 4 },
});
