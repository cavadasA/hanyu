import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { toUserMessage, type UserSettings } from '@hanyu/data';
import { useFocusEffect, useRouter } from 'expo-router';
import { getData } from '../lib/data';
import { goalSummary } from '../settings/studyPlan';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { ErrorBanner } from '../ui/ErrorBanner';
import { Screen } from '../ui/Screen';

interface HeroStats {
  mastered: number;
  accuracy: number | null;
}

/**
 * Tú responde «¿cómo voy?» y «¿qué estoy preparando?». La configuración está en
 * Ajustes (el engranaje), el plan en su pantalla y lo de las tarjetas en Repasos.
 */
export default function YouScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [heroStats, setHeroStats] = useState<HeroStats | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setSettings((await getData().settings.getSettings()) as UserSettings);
    } catch (caught) {
      setError(toUserMessage(caught));
      setLoading(false);
      return;
    }

    // El resumen es secundario: sin él, la portada enseña un guion.
    try {
      const dashboard = (await getData().stats.getDashboard()) as {
        cards: { by_status: Partial<Record<string, number>> };
        exercise_stats: { accuracy: number | null };
      };
      setHeroStats({
        mastered: dashboard.cards?.by_status?.mastered ?? 0,
        accuracy: dashboard.exercise_stats?.accuracy ?? null,
      });
    } catch {
      setHeroStats(null);
    }
    setLoading(false);
  }, []);

  // Al volver a Tú, el plan puede haber cambiado: Hoy sube de nivel solo.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (loading && !settings) {
    return (
      <Screen scroll={false}>
        <ActivityIndicator />
      </Screen>
    );
  }

  const currentLevel = settings?.current_level ?? 1;
  const firstDay = heroStats !== null && heroStats.mastered === 0 && heroStats.accuracy === null;

  return (
    <Screen>
      <View style={styles.headerRow}>
        <Text style={[styles.heading, { color: colors.text }]}>Tú</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ajustes"
          hitSlop={8}
          onPress={() => router.push('/you/settings')}
          style={({ pressed }) => [styles.gear, pressed ? { opacity: 0.6 } : null]}
        >
          <Ionicons name="settings-outline" size={20} color={colors.vermilion} />
          <Text style={[styles.gearLabel, { color: colors.vermilion }]}>Ajustes</Text>
        </Pressable>
      </View>

      {error ? <ErrorBanner message={error} onRetry={load} /> : null}

      <View style={[styles.hero, { backgroundColor: colors.vermilion }]}>
        <Text style={[styles.cardTitle, { color: colors.onAccentMuted }]}>TU PROGRESO</Text>
        <Text style={[styles.heroMetric, { color: colors.onAccent }]}>
          {heroStats ? String(heroStats.mastered) : '—'}
        </Text>
        <Text style={[styles.heroLabel, { color: colors.onAccent }]}>palabras dominadas</Text>
        <Text style={[styles.heroMuted, { color: colors.onAccentMuted }]}>
          {heroStats?.accuracy != null
            ? `HSK ${currentLevel} · ${Math.round(heroStats.accuracy)}% de aciertos`
            : `HSK ${currentLevel}`}
        </Text>
        <View style={[styles.heroDivider, { backgroundColor: colors.onAccent + '33' }]} />
        <CardLink
          label={firstDay ? 'Ver tu punto de partida' : 'Ver progreso'}
          color={colors.onAccent}
          onPress={() => router.push('/you/progress')}
        />
      </View>

      {settings ? (
        <View style={[styles.planCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.vermilion }]}>PLAN DE ESTUDIO</Text>
          <Text style={[styles.planLevel, { color: colors.text }]}>{`Estudias HSK ${settings.current_level}`}</Text>
          <Text style={[styles.planGoal, { color: colors.textMuted }]}>{goalSummary(settings)}</Text>
          <View style={[styles.heroDivider, { backgroundColor: colors.border }]} />
          <CardLink label="Editar plan" color={colors.vermilion} onPress={() => router.push('/you/plan')} />
        </View>
      ) : null}
    </Screen>
  );
}

function CardLink({ label, color, onPress }: { label: string; color: string; onPress(): void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.cardLink, pressed ? { opacity: 0.6 } : null]}
    >
      <Text style={[styles.cardLinkLabel, { color }]}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: tokens.spacing.xs,
  },
  heading: { fontSize: tokens.fontSize.xl, fontWeight: '700' },
  gear: { flexDirection: 'row', alignItems: 'center', gap: tokens.spacing.xs, minHeight: 44 },
  gearLabel: { fontSize: tokens.fontSize.md, fontWeight: '600' },
  hero: {
    borderRadius: tokens.radius.xl,
    paddingTop: tokens.spacing.lg,
    paddingHorizontal: tokens.spacing.xl,
    paddingBottom: tokens.spacing.sm,
    gap: tokens.spacing.xs,
  },
  cardTitle: { fontSize: tokens.fontSize.xs, fontWeight: '700', letterSpacing: 0.8 },
  heroMetric: { fontSize: tokens.fontSize.hanzi, fontWeight: '700' },
  heroLabel: { fontSize: tokens.fontSize.md, fontWeight: '600' },
  heroMuted: { fontSize: tokens.fontSize.sm },
  heroDivider: { height: StyleSheet.hairlineWidth, marginTop: tokens.spacing.sm },
  planCard: {
    borderRadius: tokens.radius.xl,
    borderWidth: 1,
    paddingTop: tokens.spacing.lg,
    paddingHorizontal: tokens.spacing.xl,
    paddingBottom: tokens.spacing.sm,
    gap: tokens.spacing.xs,
  },
  planLevel: { fontSize: tokens.fontSize.lg, fontWeight: '700' },
  planGoal: { fontSize: tokens.fontSize.md },
  cardLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  cardLinkLabel: { fontSize: tokens.fontSize.md, fontWeight: '700' },
});
