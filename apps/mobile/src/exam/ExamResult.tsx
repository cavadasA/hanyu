// Resultado del simulacro: porcentaje por sección y total, aciertos por parte y la parte
// que más arrastra. El HSK 3.0 no ha publicado su escala, así que no hay «aprobado».
// Con 造句 (HSK 3) enseña cada frase escrita junto a la de referencia y dice cómo se corrige.
import { StyleSheet, Text, View } from 'react-native';
import type { ExamAttempt } from '@hanyu/data';
import { examPartTitle, type ExamPartCode } from '@hanyu/domain';
import { Button } from '../ui/Button';
import { useTheme } from '../theme/ThemeProvider';

const SECTION_TITLES = { listening: '听力', reading: '阅读', writing: '书写' } as const;

export function ExamResult({ attempt, onClose }: { attempt: ExamAttempt; onClose(): void }) {
  const { colors } = useTheme();
  const parts = Object.entries(attempt.part_scores) as Array<[ExamPartCode, { correct: number; total: number; percent: number }]>;
  const weakest = parts.reduce<[ExamPartCode, number] | null>(
    (lowest, [part, score]) => (lowest === null || score.percent < lowest[1] ? [part, score.percent] : lowest),
    null,
  );

  return (
    <View style={styles.wrap}>
      <Text style={[styles.heading, { color: colors.textMuted }]}>{`Simulacro HSK ${attempt.level} · forma ${attempt.form_code}`}</Text>
      <Text style={[styles.total, { color: colors.text }]}>{attempt.total_percent} %</Text>
      <Text style={[styles.note, { color: colors.textMuted }]}>
        El HSK 3.0 aún no ha publicado su escala de puntuación; esto es tu porcentaje de aciertos.
      </Text>
      {attempt.repeated ? (
        <Text style={[styles.note, { color: colors.textMuted }]}>
          Esta forma ya la habías hecho: el resultado no cuenta como estimación de tu nivel.
        </Text>
      ) : null}
      {(Object.keys(SECTION_TITLES) as Array<keyof typeof SECTION_TITLES>).map(section => {
        const score = attempt.section_scores[section];
        return score ? (
          <Text key={section} style={[styles.line, { color: colors.text }]}>
            {SECTION_TITLES[section]}: {score.percent} % ({score.correct}/{score.total})
          </Text>
        ) : null;
      })}
      <View style={styles.parts}>
        {parts.map(([part, score]) => (
          <Text key={part} style={[styles.part, { color: colors.textMuted }]}>
            {examPartTitle(part)}: {score.correct}/{score.total}
          </Text>
        ))}
      </View>
      {weakest ? (
        <Text style={[styles.line, { color: colors.vermilion }]}>La parte que más te arrastra: {examPartTitle(weakest[0])}</Text>
      ) : null}
      {attempt.sentence_review?.length ? (
        <View style={styles.review}>
          <Text style={[styles.line, { color: colors.text }]}>造句: tus frases</Text>
          <Text style={[styles.note, { color: colors.textMuted }]}>
            En el examen real las corrige un examinador. Aquí cuenta como bien una frase que usa la palabra, tiene al menos tres caracteres más que ella, termina con punto, exclamación o interrogación chinos («。», «！», «？») y está escrita en chino. La de referencia es una entre muchas posibles.
          </Text>
          {attempt.sentence_review.map(entry => (
            <View key={`${entry.slug}:${entry.index}`} style={styles.sentence}>
              <Text style={[styles.word, { color: colors.text }]}>
                {entry.word} {entry.correct ? '✓' : '✗'}
              </Text>
              <Text style={{ color: colors.text }}>{typeof entry.given === 'string' && entry.given.trim() ? entry.given : 'Sin responder'}</Text>
              <Text style={{ color: colors.textMuted }}>Referencia: {entry.reference}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <Button label="Cerrar" onPress={onClose} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  total: { fontSize: 48, fontWeight: '700' },
  note: { fontSize: 14 },
  line: { fontSize: 17, fontWeight: '600' },
  parts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  part: { fontSize: 14 },
  heading: { fontSize: 15, fontWeight: '600' },
  review: { gap: 10 },
  sentence: { gap: 2 },
  word: { fontSize: 18, fontWeight: '700' },
});
