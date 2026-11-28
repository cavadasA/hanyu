// Progreso por nivel (Plan 16): lo dominado del nivel actual, lo que falta
// para el siguiente y, con examen, la preparación para ese nivel. Las cifras y
// el umbral salen de @hanyu/domain y de la base; aquí sólo se dicen.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LEVEL_UP_GRAMMAR_RATIO, LEVEL_UP_WORD_RATIO } from '@hanyu/domain';
import { getData } from '../lib/data';
import { useTheme } from '../theme/ThemeProvider';
import { tokens } from '../theme/tokens';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

type Overview = Awaited<ReturnType<ReturnType<typeof getData>['level']['getOverview']>>;

const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

function longDate(value: string | null | undefined): string | null {
  const match = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  return match ? `${Number(match[3])} de ${MONTHS[Number(match[2]) - 1]} de ${match[1]}` : null;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function missingParts(overview: Overview): { parts: string[]; verb: 'falta' | 'faltan' } {
  const { words_needed: words, grammar_needed: grammar } = overview.status;
  const parts = [
    words > 0 ? plural(words, 'palabra asentada', 'palabras asentadas') : null,
    grammar > 0 ? plural(grammar, 'punto de gramática', 'puntos de gramática') : null,
  ].filter((part): part is string => part !== null);
  const verb = (words > 0 ? words : grammar) === 1 && parts.length === 1 ? 'falta' : 'faltan';
  return { parts, verb };
}

function missingText(overview: Overview): string {
  const next = overview.next_level;
  const { parts, verb } = missingParts(overview);
  if (parts.length === 0) {
    return `Ya cumples lo que pide HSK ${next}: subes la próxima vez que abras Hoy.`;
  }
  return `Para pasar a HSK ${next} te ${verb} ${parts.join(' y ')}.`;
}

/**
 * En el último nivel de la app: lo que falta para dominarlo, con el mismo
 * umbral que la subida. «Has llegado al último nivel» sonaba a meta cumplida
 * para quien acababa de empezar en él.
 */
function lastLevelText(overview: Overview): string {
  const level = overview.current_level;
  const { parts, verb } = missingParts(overview);
  if (parts.length === 0) return `Has dominado HSK ${level}, el último nivel de la app.`;
  return `HSK ${level} es el último nivel de la app. Para dominarlo te ${verb} ${parts.join(' y ')}.`;
}

function thresholdText(): string {
  const grammar = LEVEL_UP_GRAMMAR_RATIO >= 1
    ? 'toda la gramática vista'
    : `el ${Math.round(LEVEL_UP_GRAMMAR_RATIO * 100)} % de la gramática vista`;
  return `Subes de nivel con el ${Math.round(LEVEL_UP_WORD_RATIO * 100)} % de las palabras asentadas y ${grammar}.`;
}

export function LevelProgressCard() {
  const { colors } = useTheme();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);
  const [deckAdded, setDeckAdded] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => getData().level.getOverview())
      .then((data) => {
        if (!cancelled) setOverview(data);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (failed) {
    return <Text style={[styles.line, { color: colors.textMuted }]}>No se pudo cargar tu nivel.</Text>;
  }
  if (!overview) return null;

  const { mastery, next_level: next, exam } = overview;
  const hasNextDeck = overview.next_deck_added || deckAdded;
  const examDate = exam ? longDate(exam.exam_date) : null;

  async function addNextDeck() {
    if (next === null || adding) return;
    setAdding(true);
    setAddError(false);
    try {
      await getData().level.addLevelDeck(next);
      setDeckAdded(true);
    } catch {
      setAddError(true);
    } finally {
      setAdding(false);
    }
  }

  return (
    <Card>
      <Text style={[styles.title, { color: colors.text }]}>{`Tu nivel: HSK ${overview.current_level}`}</Text>
      <Text style={[styles.line, { color: colors.text }]}>
        {`Palabras asentadas: ${mastery.settled_words} de ${mastery.total_words}`}
      </Text>
      <Text style={[styles.line, { color: colors.text }]}>
        {`Gramática vista: ${mastery.seen_grammar} de ${mastery.total_grammar}`}
      </Text>

      {next === null ? (
        <Text style={[styles.line, { color: colors.text }]}>{lastLevelText(overview)}</Text>
      ) : (
        <>
          <Text style={[styles.line, { color: colors.text }]}>{missingText(overview)}</Text>
          <Text style={[styles.caption, { color: colors.textMuted }]}>{thresholdText()}</Text>
        </>
      )}

      {exam ? (
        <View style={styles.block}>
          <Text style={[styles.subtitle, { color: colors.text }]}>
            {`Examen de HSK ${exam.exam_level}${examDate ? ` · ${examDate}` : ''}: preparado al ${exam.percent} %`}
          </Text>
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            {`Palabras de HSK 1 a ${exam.exam_level} asentadas: ${exam.settled_words} de ${exam.total_words} · gramática vista: ${exam.seen_grammar} de ${exam.total_grammar}`}
          </Text>
        </View>
      ) : null}

      {next !== null ? (
        <View style={styles.block}>
          {hasNextDeck ? (
            <Text style={[styles.caption, { color: colors.textMuted }]}>{`Ya tienes el mazo de HSK ${next}`}</Text>
          ) : (
            <>
              <Button
                label={`Añadir ya el mazo de HSK ${next}`}
                variant="outline"
                disabled={adding}
                onPress={() => void addNextDeck()}
              />
              {addError ? (
                <Text style={[styles.caption, { color: colors.vermilion }]}>No se pudo añadir el mazo. Inténtalo de nuevo.</Text>
              ) : null}
            </>
          )}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 17, fontWeight: '700' },
  subtitle: { fontSize: 15, fontWeight: '600' },
  line: { fontSize: 14, marginTop: 4 },
  caption: { fontSize: 13, marginTop: 4 },
  block: { marginTop: tokens.spacing.md, gap: tokens.spacing.xs },
});
