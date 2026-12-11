import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  toUserMessage,
  isValidExamDate,
  type CardOrder,
  type LearnerSkillState,
  type ThemePreference,
  type UserSettings,
} from '@hanyu/data';
import { useFocusEffect, useRouter } from 'expo-router';
import { getData } from '../lib/data';
import { useOfflineReview } from '../offline/OfflineReviewProvider';
import { useSession } from '../session/SessionProvider';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { ErrorBanner } from '../ui/ErrorBanner';
import { NumberRow } from '../ui/NumberRow';
import { OptionRow } from '../ui/OptionRow';
import { Screen } from '../ui/Screen';
import { OFFERED_LEVELS } from '../onboarding/placement';
import { ReminderRow } from '../reminders/ReminderRow';

const THEMES: readonly ThemePreference[] = ['light', 'dark', 'system'];
const ORDERS: readonly CardOrder[] = ['due', 'frequency'];
// Plan 16: sólo los niveles con contenido (OFFERED_LEVELS).
const LEVELS = OFFERED_LEVELS.map(String) as readonly string[];
const EXAM_LEVEL_LABELS: Record<string, string> = Object.fromEntries(LEVELS.map((level) => [level, `HSK ${level}`]));
const GOALS = ['learn', 'exam'] as const;
const GOAL_LABELS = { learn: 'Aprender', exam: 'Examen HSK' } as const;
const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

/** «19 de diciembre de 2026». */
function longDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return match ? `${Number(match[3])} de ${MONTHS[Number(match[2]) - 1]} de ${match[1]}` : value;
}

/** Qué pasa con los mazos al cambiar de nivel a mano (Plan 16). */
function levelChangeMessage(from: number, to: number): string {
  if (to > from) {
    return `Las palabras nuevas, la gramática y las lecturas saldrán de HSK ${to}. `
      + `Si no tienes el mazo de HSK ${to}, se añade; tus otros mazos siguen activos y sus repasos continúan.`;
  }
  return `Las palabras nuevas, la gramática y las lecturas volverán a salir de HSK ${to}. `
    + 'No se borra nada: tus mazos siguen activos y sus repasos continúan. '
    + `Si ya tienes asentado lo que pide HSK ${to}, Hoy te volverá a subir.`;
}
const SUPPORT_LANGUAGES = ['es', 'en'] as const;
const THEME_LABELS: Record<ThemePreference, string> = { light: 'Claro', dark: 'Oscuro', system: 'Sistema' };
const ORDER_LABELS: Record<CardOrder, string> = { due: 'Por vencimiento', frequency: 'Por frecuencia' };
const SUPPORT_LANGUAGE_LABELS = { es: 'Español', en: 'Inglés' } as const;
const RETENTION_OPTIONS = [
  { value: 0.85, label: 'Relajado', detail: '0,85' },
  { value: 0.9, label: 'Equilibrado', detail: '0,90' },
  { value: 0.95, label: 'Exigente', detail: '0,95' },
] as const;
const RETENTION_DETAILS = Object.fromEntries(RETENTION_OPTIONS.map((option) => [option.label, option.detail]));

interface HeroStats {
  mastered: number;
  accuracy: number | null;
}

export default function YouScreen() {
  const { colors, setPreference } = useTheme();
  const { session, signOut, forgetDevice } = useSession();
  const router = useRouter();
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  // P2: Apple exige poder borrar la cuenta desde la app. Dos confirmaciones;
  // el borrado lo hace el servidor (Edge Function delete-account).
  async function deleteAccountNow() {
    setDeleteError('');
    setDeleting(true);
    try {
      await getData().account.deleteAccount();
      await forgetDevice();
      await signOut().catch(() => undefined);
    } catch (caught) {
      setDeleteError(toUserMessage(caught));
    } finally {
      setDeleting(false);
    }
  }

  function confirmDeleteAccount() {
    Alert.alert(
      '¿Eliminar tu cuenta?',
      'Se borrarán tu progreso, tus mazos, tus repasos y tus simulacros. No se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Continuar',
          onPress: () =>
            Alert.alert('Última confirmación', 'Tu cuenta y todos tus datos se borrarán ahora.', [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Eliminar mi cuenta', style: 'destructive', onPress: () => void deleteAccountNow() },
            ]),
        },
      ],
    );
  }
  const { updateReviewSettings } = useOfflineReview();
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [heroStats, setHeroStats] = useState<HeroStats | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [leeches, setLeeches] = useState<LearnerSkillState[]>([]);
  const [draftExamDate, setDraftExamDate] = useState('');
  const [examDateError, setExamDateError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const loaded = (await getData().settings.getSettings()) as UserSettings;
      setSettings(loaded);
      setDraftExamDate(loaded.exam_date ?? '');
      setExamDateError('');
    } catch (caught) {
      setError(toUserMessage(caught));
      setLoading(false);
      return;
    }

    // Best-effort dashboard stats for the hero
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
      // Dashboard is non-critical — hero degrades gracefully
    }

    try {
      const skills = getData().skills;
      if (typeof skills?.getLeechStates === 'function') {
        setLeeches(await skills.getLeechStates('recognition'));
      }
    } catch {
      // Leech management is non-critical — settings remain usable offline.
    }

    setLoading(false);
  }, []);

  // Al volver a Tú, los ajustes pueden haber cambiado: Hoy sube de nivel solo.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  function confirmLevel(level: number) {
    if (!settings || saving || level === settings.current_level) return;
    Alert.alert(
      level > settings.current_level ? `¿Pasar a HSK ${level}?` : `¿Volver a HSK ${level}?`,
      levelChangeMessage(settings.current_level, level),
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: `Cambiar a HSK ${level}`, onPress: () => void changeLevel(level) },
      ],
    );
  }

  function changeGoal(goal: 'learn' | 'exam') {
    if (!settings || saving || goal === settings.goal) return;
    if (goal === 'exam') {
      void save({ goal: 'exam', exam_level: settings.exam_level ?? settings.current_level });
      return;
    }
    const leave = () => {
      setDraftExamDate('');
      setExamDateError('');
      void save({ goal: 'learn', exam_level: null, exam_date: null });
    };
    if (!settings.exam_date) {
      leave();
      return;
    }
    Alert.alert(
      '¿Dejar de preparar el examen?',
      `Se quitará la fecha de tu examen de HSK ${settings.exam_level ?? settings.current_level} `
        + `(${longDate(settings.exam_date)}) y Hoy dejará de proponerte el simulacro.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Dejar el examen', style: 'destructive', onPress: leave },
      ],
    );
  }

  /** Cambio de nivel a mano (Plan 16): el nivel y el mazo de ese nivel. */
  async function changeLevel(level: number) {
    if (saving || !settings) return;
    const previous = settings;
    setSaving(true);
    setError('');
    setSettings({ ...settings, current_level: level });
    try {
      await getData().level.setCurrentLevel(level);
    } catch (caught) {
      setSettings(previous);
      setError(toUserMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  async function save(patch: Partial<UserSettings>) {
    if (saving) {
      return;
    }

    const previous = settings;
    const previousTheme = previous?.theme;
    setSaving(true);
    setSettings((current) => (current ? { ...current, ...patch } : current));
    setError('');

    if (patch.theme) {
      setPreference(patch.theme);
    }

    try {
      const saved = (await getData().settings.updateSettings(patch)) as UserSettings;
      setSettings(saved);
      if (patch.exam_date !== undefined) {
        setDraftExamDate(saved.exam_date ?? '');
      }
      if (patch.request_retention !== undefined) {
        updateReviewSettings({ request_retention: saved.request_retention });
      }
    } catch (caught) {
      setSettings(previous);
      if (patch.theme && previousTheme) {
        setPreference(previousTheme);
      }
      setError(toUserMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  async function reactivate(state: LearnerSkillState) {
    try {
      const skills = getData().skills;
      if (typeof skills?.clearLeech !== 'function') return;
      await skills.clearLeech({
        target_kind: state.target_kind,
        target_id: state.target_id,
        skill: state.skill,
      });
      setLeeches((current) => current.filter((entry) => entry.id !== state.id));
    } catch (caught) {
      setError(toUserMessage(caught));
    }
  }

  if (loading && !settings) {
    return (
      <Screen scroll={false}>
        <ActivityIndicator />
      </Screen>
    );
  }

  const userEmail = session?.user?.email ?? '-';
  const userInitials = userEmail !== '-' ? userEmail.slice(0, 2).toUpperCase() : 'HY';
  const currentLevel = settings?.current_level ?? 2;

  return (
    <Screen>
      {/* Header */}
      <View style={styles.headerRow}>
        <Text style={[styles.heading, { color: colors.text }]}>Tú</Text>
        <View style={[styles.sealBadge, { backgroundColor: colors.vermilion }]}>
          <Text style={[styles.sealText, { color: colors.onAccent }]}>漢</Text>
        </View>
      </View>

      {error ? <ErrorBanner message={error} onRetry={load} /> : null}

      {/* Hero — vermilion achievement card */}
      <View style={[styles.hero, { backgroundColor: colors.vermilion }]}>
        <Text style={[styles.heroMetric, { color: colors.onAccent }]}>
          {heroStats ? String(heroStats.mastered) : '—'}
        </Text>
        <Text style={[styles.heroLabel, { color: colors.onAccentMuted }]}>palabras dominadas</Text>
        <View style={[styles.heroDivider, { backgroundColor: colors.onAccent + '33' }]} />
        <Text style={[styles.heroMuted, { color: colors.onAccentMuted }]}>
          {heroStats?.accuracy != null
            ? `HSK ${currentLevel} · ${Math.round(heroStats.accuracy)}% de aciertos`
            : `HSK ${currentLevel}`}
        </Text>
      </View>

      {/* Compact profile row */}
      <View style={[styles.profileRow, { borderBottomColor: colors.border }]}>
        <View
          style={[
            styles.avatar,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.avatarText, { color: colors.vermilion }]}>{userInitials}</Text>
        </View>
        <View style={styles.profileDetails}>
          <Text style={[styles.userEmail, { color: colors.text }]}>{userEmail}</Text>
          <Text style={[styles.userRole, { color: colors.textMuted }]}>Estudiante autodidacta</Text>
        </View>
      </View>

      {settings ? (
        /* Grouped Settings Panel */
        <View
          style={[
            styles.groupedPanel,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {/* Section 1: Study Targets */}
          <View style={styles.panelSection}>
            <Text style={[styles.sectionTitle, { color: colors.vermilion }]}>TU OBJETIVO</Text>
            <OptionRow
              label="Nivel de estudio"
              value={String(settings.current_level)}
              options={LEVELS}
              onChange={(level) => confirmLevel(Number(level))}
              disabled={saving}
            />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <OptionRow
              label="Objetivo"
              value={settings.goal === 'exam' ? 'exam' : 'learn'}
              options={GOALS}
              labels={GOAL_LABELS}
              onChange={(goal) => changeGoal(goal)}
              disabled={saving}
            />
            {settings.goal === 'exam' ? (
              <>
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
                <OptionRow
                  label="Examen objetivo"
                  value={String(settings.exam_level ?? settings.current_level)}
                  options={LEVELS}
                  labels={EXAM_LEVEL_LABELS}
                  onChange={(level) => save({ exam_level: Number(level) })}
                  disabled={saving}
                />
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <View style={styles.examDateRow}>
                <View style={styles.examDateCopy}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>Fecha del examen</Text>
                  <Text style={[styles.rowHint, { color: colors.textMuted }]}>AAAA-MM-DD</Text>
                </View>
                <TextInput
                  accessibilityLabel="Fecha del examen"
                  value={draftExamDate}
                  onChangeText={(value) => {
                    setDraftExamDate(value);
                    setExamDateError('');
                  }}
                  placeholder="AAAA-MM-DD"
                  placeholderTextColor={colors.textMuted}
                  editable={!saving}
                  autoCapitalize="none"
                  keyboardType="numbers-and-punctuation"
                  style={[styles.examDateInput, { color: colors.text, borderColor: colors.border }]}
                />
                {examDateError ? (
                  <Text style={[styles.examDateError, { color: colors.vermilion }]}>{examDateError}</Text>
                ) : null}
                <Button
                  label="Guardar la fecha del examen"
                  variant="outline"
                  onPress={() => {
                    const value = draftExamDate.trim();
                    if (value && !isValidExamDate(value)) {
                      setExamDateError('Usa una fecha real con formato AAAA-MM-DD');
                      return;
                    }
                    void save({ exam_date: value || null });
                  }}
                  disabled={saving}
                />
                {settings.exam_date ? (
                  <Button
                    label="Quitar la fecha"
                    variant="outline"
                    onPress={() => {
                      setDraftExamDate('');
                      setExamDateError('');
                      void save({ exam_date: null });
                    }}
                    disabled={saving}
                  />
                ) : null}
              </View>
              </>
            ) : null}
          </View>

          <View style={[styles.sectionDivider, { backgroundColor: colors.border }]} />

          {/* Estudio diario */}
          <View style={styles.panelSection}>
            <Text style={[styles.sectionTitle, { color: colors.vermilion }]}>ESTUDIO DIARIO</Text>
            <ReminderRow />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <OptionRow
              label="Idioma de las glosas"
              value={settings.support_language}
              options={SUPPORT_LANGUAGES}
              labels={SUPPORT_LANGUAGE_LABELS}
              onChange={(support_language) => save({ support_language })}
              disabled={saving}
            />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <NumberRow
              label="Tarjetas nuevas al día"
              value={settings.new_cards_per_day}
              min={0}
              max={100}
              step={5}
              onChange={(new_cards_per_day) => save({ new_cards_per_day })}
              disabled={saving}
            />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <NumberRow
              label="Límite de repasos al día"
              value={settings.review_limit_per_day}
              min={10}
              max={999}
              step={10}
              onChange={(review_limit_per_day) => save({ review_limit_per_day })}
              disabled={saving}
            />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <NumberRow
              label="Tamaño de la sesión"
              value={settings.session_size}
              min={5}
              max={200}
              step={5}
              onChange={(session_size) => save({ session_size })}
              disabled={saving}
            />
          </View>

          <View style={[styles.sectionDivider, { backgroundColor: colors.border }]} />

          {/* Section 2: Algorithm */}
          <View style={styles.panelSection}>
            <Text style={[styles.sectionTitle, { color: colors.vermilion }]}>ALGORITMO DE REPASO</Text>
            <OptionRow
              label="Retención objetivo"
              value={
                RETENTION_OPTIONS.find((option) => option.value === settings.request_retention)?.label
                  ?? RETENTION_OPTIONS[1].label
              }
              options={RETENTION_OPTIONS.map((option) => option.label)}
              sublabels={RETENTION_DETAILS}
              onChange={(label) => {
                const option = RETENTION_OPTIONS.find((entry) => entry.label === label);
                if (option) void save({ request_retention: option.value });
              }}
              disabled={saving}
            />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <OptionRow
              label="Orden de las tarjetas"
              value={settings.card_order}
              options={ORDERS}
              labels={ORDER_LABELS}
              onChange={(card_order) => save({ card_order })}
              disabled={saving}
            />
          </View>

          <View style={[styles.sectionDivider, { backgroundColor: colors.border }]} />

          {/* Section 3: Appearance */}
          <View style={styles.panelSection}>
            <Text style={[styles.sectionTitle, { color: colors.vermilion }]}>APARIENCIA</Text>
            <OptionRow
              label="Tema"
              value={settings.theme}
              options={THEMES}
              labels={THEME_LABELS}
              onChange={(theme) => save({ theme })}
              disabled={saving}
            />
          </View>
        </View>
      ) : null}

      {leeches.length > 0 ? (
        <View
          style={[
            styles.groupedPanel,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.panelSection}>
            <Text style={[styles.sectionTitle, { color: colors.vermilion }]}>NECESITAN ATENCIÓN</Text>
            <Text style={[styles.leechBody, { color: colors.textMuted }]}>Estas tarjetas te han costado una y otra vez.</Text>
            {leeches.map((state) => (
              <View key={state.id} style={styles.leechRow}>
                <Text style={[styles.leechLabel, { color: colors.text }]}>
                  {state.word?.hanzi ?? `Palabra ${state.target_id}`} · {state.lapses} {state.lapses === 1 ? 'fallo' : 'fallos'}
                </Text>
                <Button label="Reactivar" variant="outline" onPress={() => void reactivate(state)} />
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <View style={styles.progressLink}>
        <Text style={[styles.sectionTitle, { color: colors.vermilion }]}>PROGRESO</Text>
        <Button label="Ver progreso" variant="outline" onPress={() => router.push('/you/progress')} />
      </View>

      <View style={styles.actionRow}>
        <Button label="Cerrar sesión" variant="secondary" onPress={signOut} />
      </View>

      <View style={styles.dangerZone}>
        <Text style={[styles.sectionTitle, { color: colors.vermilion }]}>LEGAL</Text>
        <Button label="Política de privacidad" variant="outline" onPress={() => router.push('/legal/privacidad?from=you')} />
        <Button label="Términos de uso" variant="outline" onPress={() => router.push('/legal/terminos?from=you')} />
      </View>

      <View style={styles.dangerZone}>
        <Text style={[styles.sectionTitle, { color: colors.vermilion }]}>CUENTA</Text>
        {deleteError ? <ErrorBanner message={deleteError} /> : null}
        <Button
          label={deleting ? 'Eliminando…' : 'Eliminar cuenta'}
          variant="outline"
          disabled={deleting}
          onPress={confirmDeleteAccount}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  progressLink: { gap: tokens.spacing.sm, marginBottom: tokens.spacing.lg },
  dangerZone: { gap: tokens.spacing.sm, marginTop: tokens.spacing.lg },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: tokens.spacing.xs,
  },
  heading: {
    fontSize: tokens.fontSize.xl,
    fontWeight: '700',
  },
  sealBadge: {
    width: 32,
    height: 32,
    borderRadius: tokens.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sealText: {
    fontSize: tokens.fontSize.sm,
    fontWeight: '800',
  },
  hero: {
    borderRadius: tokens.radius.xl,
    paddingVertical: tokens.spacing.lg,
    paddingHorizontal: tokens.spacing.xl,
    gap: tokens.spacing.xs,
    marginBottom: tokens.spacing.md,
  },
  heroMetric: {
    fontSize: tokens.fontSize.hanzi,
    fontWeight: '700',
  },
  heroLabel: {
    fontSize: tokens.fontSize.sm,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  heroDivider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: tokens.spacing.xs,
  },
  heroMuted: {
    fontSize: tokens.fontSize.sm,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.md,
    paddingVertical: tokens.spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: tokens.spacing.md,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: tokens.fontSize.md,
    fontWeight: '700',
  },
  profileDetails: {
    flex: 1,
    gap: 2,
  },
  examDateRow: {
    gap: tokens.spacing.sm,
  },
  examDateCopy: {
    gap: 2,
  },
  rowLabel: {
    fontSize: tokens.fontSize.sm,
    fontWeight: '600',
  },
  rowHint: {
    fontSize: tokens.fontSize.xs,
  },
  examDateInput: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: tokens.radius.sm,
    paddingHorizontal: tokens.spacing.sm,
    fontSize: tokens.fontSize.sm,
  },
  examDateError: {
    fontSize: tokens.fontSize.xs,
  },
  userEmail: {
    fontSize: tokens.fontSize.sm,
    fontWeight: '600',
  },
  userRole: {
    fontSize: tokens.fontSize.xs,
    fontWeight: '500',
  },
  groupedPanel: {
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    padding: tokens.spacing.lg,
    gap: tokens.spacing.lg,
  },
  panelSection: {
    gap: tokens.spacing.sm,
  },
  sectionTitle: {
    fontSize: tokens.fontSize.xs,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: tokens.spacing.xs,
  },
  sectionDivider: {
    height: StyleSheet.hairlineWidth,
  },
  actionRow: {
    marginTop: tokens.spacing.md,
  },
  leechBody: { fontSize: tokens.fontSize.sm },
  leechRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacing.sm,
  },
  leechLabel: { flex: 1, fontSize: tokens.fontSize.sm },
});
