import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { toUserMessage, type GrammarPoint, type HskLevel } from '@hanyu/data';
import { bilingualLabel } from '../lib/bilingual';
import { getData } from '../lib/data';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Badge } from '../ui/Badge';
import { Card } from '../ui/Card';
import { EmptyState } from '../ui/EmptyState';
import { ErrorBanner } from '../ui/ErrorBanner';
import { Screen } from '../ui/Screen';
import { BackLink } from '../navigation/BackLink';

const LEVELS: HskLevel[] = [1, 2, 3];

export function GrammarScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const grammarApi = useRef(getData().grammar);
  const [level, setLevel] = useState<HskLevel>(1);
  const [points, setPoints] = useState<GrammarPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load(nextLevel = level) {
    setLoading(true);
    setError(null);
    try {
      setPoints(await grammarApi.current.getGrammar(nextLevel));
    } catch (caught) {
      setError(toUserMessage(caught));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(level);
  }, [level]);

  // La lista abre en el nivel de estudio, como Lecturas; antes, siempre en HSK 1.
  // Si se elige otro antes de que lleguen los ajustes, manda la elección.
  const picked = useRef(false);
  useEffect(() => {
    let active = true;
    void Promise.resolve(getData().settings?.getSettings?.())
      .then((settings) => {
        const current = (settings as { current_level?: number } | null)?.current_level;
        if (active && !picked.current && LEVELS.includes(current as HskLevel)) setLevel(current as HskLevel);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return (
    <Screen>
      <View>
        <BackLink label="Biblioteca" href="/library" />
        <Text style={[styles.title, { color: colors.text }]}>Gramática</Text>
      </View>

      <View style={styles.filters}>
        {LEVELS.map(value => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityLabel={`HSK ${value}`}
            accessibilityState={{ selected: level === value }}
            onPress={() => {
              picked.current = true;
              setLevel(value);
            }}
            style={[
              styles.filter,
              {
                borderColor: level === value ? colors.vermilion : colors.border,
                backgroundColor: level === value ? colors.surface : colors.bg,
              },
            ]}
          >
            <Text style={{ color: colors.text }}>HSK {value}</Text>
          </Pressable>
        ))}
      </View>

      {error ? <ErrorBanner message={error} onRetry={() => load(level)} /> : null}
      {loading ? <ActivityIndicator /> : null}

      {!loading && points.length === 0 ? (
        <EmptyState title="No hay puntos de gramática" body="Prueba con otro nivel HSK." />
      ) : null}

      {points.map(point => (
        <Pressable
          key={point.id}
          accessibilityRole="button"
          accessibilityLabel={bilingualLabel(point.title, point.title_es)}
          onPress={() =>
            router.push({
              pathname: '/library/grammar/[id]',
              params: { id: String(point.id), level: String(level) },
            })
          }
        >
          <Card>
            <View style={styles.pointHeader}>
              <View style={styles.titles}>
                <Text style={[styles.cardTitle, { color: colors.text }]}>{point.title}</Text>
                {point.title_es ? (
                  <Text style={[styles.spanish, { color: colors.textMuted }]}>{point.title_es}</Text>
                ) : null}
              </View>
              <Badge label={`HSK ${point.hsk_level}`} />
            </View>
            {point.pattern ? (
              <Text style={[styles.pattern, { color: colors.textMuted }]}>{point.pattern}</Text>
            ) : null}
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: tokens.fontSize.xl,
    fontWeight: '800',
    marginTop: tokens.spacing.xs,
  },
  filters: {
    flexDirection: 'row',
    gap: tokens.spacing.sm,
  },
  filter: {
    flex: 1,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: tokens.spacing.md,
  },
  titles: {
    flex: 1,
    gap: 2,
  },
  spanish: {
    fontSize: tokens.fontSize.md,
  },
  cardTitle: {
    fontSize: tokens.fontSize.lg,
    fontWeight: '700',
  },
  pattern: {
    fontSize: tokens.fontSize.sm,
    lineHeight: 20,
  },
});
