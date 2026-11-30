import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { openInTab } from '../navigation/openInTab';
import { findExamInProgress, type ExamProgress } from '../exam/examProgressStore';
import { useSession } from '../session/SessionProvider';
import { Ionicons } from '@expo/vector-icons';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  toUserMessage,
  type FlashcardStats,
  type PlanStep,
  type StreakPayload,
  type TodayPayload,
} from '@hanyu/data';
import { LEVEL_UP_WORD_RATIO } from '@hanyu/domain';
import { getData } from '../lib/data';
import {
  clearReviewSession,
  loadReviewSession,
  type ReviewSessionSnapshot,
} from '../lib/reviewSessionStore';
import { useOfflineReview } from '../offline/OfflineReviewProvider';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { ActiveSessionBanner } from '../ui/ActiveSessionBanner';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ErrorBanner } from '../ui/ErrorBanner';
import { ProgressRing } from '../ui/ProgressRing';
import { Screen } from '../ui/Screen';
import { StatusBarChart } from '../ui/StatusBarChart';
import { reasonToText, unavailableToText } from '../lib/planCopy';
import { studyModeHref } from '../lib/useRequestedStudyMode';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const WEEKDAYS = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
];

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

const MOTION_DISABLED = process.env.NODE_ENV === 'test';
const EASE = Easing.out(Easing.cubic);

function dateLabel(): string {
  const now = new Date();
  const weekday = WEEKDAYS[now.getDay()];
  return `${weekday[0].toUpperCase()}${weekday.slice(1)}, ${now.getDate()} de ${MONTHS[now.getMonth()]}`;
}

function fraction(completed: number, target: number): `${number}%` {
  if (target <= 0) {
    return '0%';
  }
  const ratio = Math.min(1, Math.max(0, completed / target));
  return `${Math.round(ratio * 100)}%`;
}

function isDone(completed: number, target: number): boolean {
  return target > 0 && completed >= target;
}

interface TodayTask {
  key: string;
  icon: IconName;
  primary: string;
  sub: string;
  why: string[];
  unitTitle?: string;
  unitTitleEs?: string;
  unitProgress?: string;
  width: `${number}%`;
  done: boolean;
  status: 'ready' | 'unavailable';
  cta?: string;
  go?: () => void;
}

const STEP_ICONS: Record<PlanStep['kind'], IconName> = {
  reviews: 'albums',
  relearning: 'refresh',
  new_items: 'sparkles',
  reading: 'book',
  exercises: 'clipboard',
  exam: 'timer',
};

const STEP_LABELS: Record<PlanStep['kind'], string> = {
  reviews: 'Repasos',
  relearning: 'Reaprendizaje',
  new_items: 'Palabras nuevas',
  reading: 'Lectura',
  exercises: 'Ejercicios',
  exam: 'Simulacro',
};

/**
 * «Tu examen de HSK 3: 15 de mayo de 2027»; sin fecha, una invitación; como
 * prueba de nivel (Plan 15), «Casi has terminado HSK 1: comprueba tu nivel».
 */
/** «19 de diciembre de 2026», o null si no es una fecha AAAA-MM-DD. */
function longDate(value: unknown): string | null {
  const match = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  return match ? `${Number(match[3])} de ${MONTHS[Number(match[2]) - 1]} de ${match[1]}` : null;
}

function examSub(payload: Record<string, unknown>): string {
  const level = typeof payload.level === 'number' ? payload.level : null;
  if (payload.purpose === 'level_check' && level !== null) {
    return `Casi has terminado HSK ${level}: comprueba tu nivel`;
  }
  const date = longDate(payload.exam_date);
  if (!date) return 'Cuando quieras: te dice dónde estás';
  const which = level !== null ? `Tu examen de HSK ${level}` : 'Tu examen';
  return `${which}: ${date}`;
}

/**
 * Plan 16: el ritmo de examen: si acelera, si ni con el máximo da tiempo o si
 * el ritmo de siempre basta. Lo calcula el dominio (examPace); aquí sólo se dice.
 */
function paceText(pace: unknown): string | null {
  if (!pace || typeof pace !== 'object') return null;
  const { new_per_day: perDay, exam_level: level, exam_date: examDate, reachable, accelerated } =
    pace as Record<string, unknown>;
  const date = longDate(examDate);
  if (typeof perDay !== 'number' || typeof level !== 'number' || !date) return null;
  if (reachable === false) {
    return `Ritmo de examen: ${perDay} al día, el máximo. Aun así no da tiempo a ver todo HSK ${level} antes del ${date}.`;
  }
  if (accelerated === false) {
    return `Con tu ritmo de ${perDay} al día te da tiempo a ver todo HSK ${level} antes del ${date}.`;
  }
  return `Ritmo de examen: ${perDay} al día para llegar a HSK ${level} el ${date}.`;
}

/** «18 repasos», «3 en reaprendizaje», «10 palabras nuevas». */
function countLabel(kind: PlanStep['kind'], count: number): string {
  if (kind === 'reviews') return `${count} ${count === 1 ? 'repaso' : 'repasos'}`;
  if (kind === 'relearning') return `${count} en reaprendizaje`;
  if (kind === 'new_items') return `${count} ${count === 1 ? 'palabra nueva' : 'palabras nuevas'}`;
  return `${STEP_LABELS[kind]}: ${count}`;
}

const START_LABELS: Record<PlanStep['kind'], string> = {
  reviews: 'Empezar repasos',
  relearning: 'Empezar reaprendizaje',
  new_items: 'Empezar a aprender',
  reading: 'Empezar lectura',
  exercises: 'Empezar ejercicios',
  exam: 'Hacer un simulacro',
};

function planStepTask(
  step: PlanStep,
  go: () => void,
): TodayTask {
  const payload = step.payload ?? {};
  const count = typeof payload.count === 'number' ? payload.count : null;
  const completed = typeof payload.completed === 'number' ? payload.completed : null;
  const dailyLimit = typeof payload.target === 'number' ? payload.target : null;
  // En repasos, target es el límite diario (200): «Repasadas 3 de 200» dejaba la
  // barra casi vacía con 14 pendientes. Lo de hoy es lo hecho más lo pendiente,
  // sin pasar del límite.
  const target = step.kind === 'reviews' && dailyLimit !== null && completed !== null && count !== null
    ? Math.min(dailyLimit, completed + count)
    : dailyLimit;
  const grammarOnly = payload.grammar_only === true;
  const label = STEP_LABELS[step.kind];
  const primary = grammarOnly
    ? 'Práctica de gramática'
    : count === null ? label : countLabel(step.kind, count);
  // Los títulos de unidad se repiten entre niveles: con el nivel, «HSK 3 · 方位名词».
  const unitLevel = typeof payload.unit_level === 'number' ? payload.unit_level : null;
  const unitTitle = typeof payload.unit_title === 'string'
    ? unitLevel !== null ? `HSK ${unitLevel} · ${payload.unit_title}` : payload.unit_title
    : undefined;
  const unitTitleEs = typeof payload.unit_title_es === 'string' && payload.unit_title_es.trim()
    ? payload.unit_title_es
    : undefined;
  const unitProgress = typeof payload.unit_progress === 'string' ? payload.unit_progress : undefined;
  const pace = step.kind === 'new_items' ? paceText(payload.pace) : null;
  const why = [...(step.why?.map(reasonToText) ?? []), ...(pace ? [pace] : [])];
  const unitProgressMatch = unitProgress?.match(/^(\d+)\/(\d+)$/);
  const unitCompleted = unitProgressMatch ? Number(unitProgressMatch[1]) : null;
  const unitTarget = unitProgressMatch ? Number(unitProgressMatch[2]) : null;
  const progressCompleted = completed ?? unitCompleted;
  const progressTarget = target ?? unitTarget;
  const progressSub = step.kind === 'reviews' && completed !== null && target !== null
    ? `Repasadas ${completed} de ${target} hoy`
    : '';

  return {
    key: step.kind,
    icon: STEP_ICONS[step.kind],
    primary,
    sub: step.status === 'unavailable'
      ? unavailableToText(step.reason, step.kind)
      : step.kind === 'exam'
        ? examSub(payload)
        : progressSub,
    why,
    unitTitle,
    unitTitleEs,
    unitProgress,
    width: progressCompleted !== null && progressTarget !== null
      ? fraction(progressCompleted, progressTarget)
      : '0%',
    done: progressCompleted !== null && progressTarget !== null
      ? isDone(progressCompleted, progressTarget)
      : false,
    status: step.status,
    cta: step.status === 'ready'
      ? grammarOnly ? 'Abrir gramática' : START_LABELS[step.kind]
      : undefined,
    go: step.status === 'ready' ? go : undefined,
  };
}

function Reveal({ index = 0, children }: { index?: number; children: ReactNode }) {
  const value = useRef(new Animated.Value(MOTION_DISABLED ? 1 : 0)).current;
  const reduceMotion = useRef(false);
  const [ready, setReady] = useState(MOTION_DISABLED);

  useEffect(() => {
    if (MOTION_DISABLED) {
      return;
    }
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) reduceMotion.current = enabled;
      })
      .catch(() => undefined)
      .finally(() => {
        if (mounted) setReady(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (MOTION_DISABLED || !ready) {
      return;
    }
    if (reduceMotion.current) {
      value.setValue(1);
      return;
    }
    const anim = Animated.timing(value, {
      toValue: 1,
      duration: 260,
      delay: index * 70,
      easing: EASE,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [ready, index, value]);

  return (
    <Animated.View
      style={{
        opacity: value,
        transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

export default function TodayScreen() {
  const { colors } = useTheme();
  const { sync } = useOfflineReview();
  const router = useRouter();
  const [today, setToday] = useState<TodayPayload | null>(null);
  const [streak, setStreak] = useState<StreakPayload>({ current: 0, longest: 0 });
  const [cards, setCards] = useState<FlashcardStats['by_status']>({});
  const [cardTotal, setCardTotal] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sessionSnapshot, setSessionSnapshot] = useState<ReviewSessionSnapshot | null>(null);
  // P4: tras «Guardar y salir», el simulacro a medias se recuerda aquí.
  const userId = useSession().session?.user?.id ?? null;
  const [examInProgress, setExamInProgress] = useState<ExamProgress | null>(null);
  // Plan 16: el aviso de subida se oculta al pulsar «Entendido», aunque falle guardarlo.
  const [levelUpSeen, setLevelUpSeen] = useState(false);

  const load = useCallback(async () => {
    setError('');

    if (sync) {
      try {
        await sync();
      } catch {
        // Offline or sync failure shouldn't block Today load
      }
    }

    const data = getData();

    try {
      const payload = (await data.today.getToday()) as TodayPayload;
      setToday(payload);
    } catch (caught) {
      setError(toUserMessage(caught));
      setLoading(false);
      return;
    }

    try {
      const dashboard = (await data.stats.getDashboard()) as {
        streak: StreakPayload;
        cards: { total: number; by_status: FlashcardStats['by_status'] };
      };
      setStreak(dashboard.streak ?? { current: 0, longest: 0 });
      setCards(dashboard.cards?.by_status ?? {});
      setCardTotal(dashboard.cards?.total ?? 0);
    } catch {
      setStreak({ current: 0, longest: 0 });
    }

    setSessionSnapshot(await loadReviewSession());
    setExamInProgress(userId ? await findExamInProgress(userId) : null);
    setLoading(false);
  }, [sync, userId]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void load();
      }
    });
    return () => sub.remove();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (loading && !today) {
    return (
      <Screen>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <View style={[styles.skeleton, { width: 190, height: 26, backgroundColor: colors.border }]} />
          </View>
        </View>
        <View style={[styles.skeletonHero, { backgroundColor: colors.surface }]} />
        <View style={[styles.skeletonCard, { backgroundColor: colors.surface, borderColor: colors.border }]} />
        <View style={[styles.skeletonCard, { backgroundColor: colors.surface, borderColor: colors.border }]} />
      </Screen>
    );
  }

  const blocks = today?.progress.total_blocks ?? 0;
  const blocksDone = today?.progress.completed_blocks ?? 0;
  const allDone = blocks > 0 && blocksDone >= blocks;
  const firstDay = streak.current === 0 && streak.longest === 0;

  const legacyTasks: TodayTask[] = today
    ? [
        {
          key: 'review',
          icon: 'albums',
          primary: `${today.flashcards.due} tarjetas pendientes`,
          sub: `Repasadas ${today.flashcards.completed} de ${today.flashcards.review_target} hoy`,
          why: [],
          width: fraction(today.flashcards.completed, today.flashcards.review_target),
          done: isDone(today.flashcards.completed, today.flashcards.review_target),
          status: 'ready',
          cta: 'Empezar repaso',
          go: () => router.push('/cards'),
        },
        {
          key: 'exercises',
          icon: 'clipboard',
          primary: `Ejercicios ${today.exercises.completed}/${today.exercises.target}`,
          sub: 'Gramática y frases',
          why: [],
          width: fraction(today.exercises.completed, today.exercises.target),
          done: isDone(today.exercises.completed, today.exercises.target),
          status: 'ready',
          cta: 'Empezar ejercicios',
          go: () => openInTab('/practice/exercises', router),
        },
        {
          key: 'reading',
          icon: 'book',
          primary: `Lectura ${today.reading.completed}/${today.reading.target}`,
          sub: today.reading.next?.title ? `Siguiente: ${today.reading.next.title}` : 'Un texto corto',
          why: [],
          width: fraction(today.reading.completed, today.reading.target),
          done: isDone(today.reading.completed, today.reading.target),
          status: 'ready',
          cta: 'Empezar lectura',
          go: () => openReading(today.reading.next?.slug),
        },
      ]
    : [];

  // «Empezar lectura» abre la lectura que propone el plan (H22), con el pinyin
  // visible si es una lectura con ayuda (P7). Sin lectura concreta, la lista.
  function openReading(slug: string | undefined, assisted = false) {
    if (!slug) {
      openInTab('/practice/readings', router);
      return;
    }
    // El lector va a pantalla completa, fuera de las pestañas.
    router.push({
      pathname: '/reading/[id]',
      params: assisted ? { id: slug, pinyin: '1' } : { id: slug },
    });
  }

  const planSteps = Array.isArray((today as (TodayPayload & { steps?: unknown }) | null)?.steps)
    ? (today as TodayPayload).steps
    : null;
  const tasks: TodayTask[] = today && planSteps
    ? planSteps.map((step) => planStepTask(step, () => {
        const payload = step.payload ?? {};
        if (step.kind === 'new_items' && typeof payload.grammar_id === 'number') {
          openInTab({
            pathname: '/library/grammar/[id]',
            params: {
              id: String(payload.grammar_id),
              level: String(typeof payload.unit_level === 'number' ? payload.unit_level : today.profile.current_level),
            },
          }, router);
        } else if (step.kind === 'exercises') {
          openInTab('/practice/exercises', router);
        } else if (step.kind === 'exam') {
          // El simulacro vive fuera de las pestañas (P4): ruta raíz /exam.
          router.push('/exam/next');
        } else if (step.kind === 'reading') {
          openReading(typeof payload.id === 'string' ? payload.id : undefined, payload.assisted === true);
        } else {
          // Reviews abre en el modo del paso: «Start learning» abría en modo Review.
          router.push(studyModeHref(step.kind === 'new_items' ? 'learn' : 'review'));
        }
      }))
    : legacyTasks;

  // El simulacro es opcional y dura casi una hora: nunca se destaca como lo siguiente.
  const nextPendingKey = tasks.find((task) => task.status === 'ready' && !task.done && task.key !== 'exam')?.key;

  return (
    <Screen
      testID="today-scroll"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.vermilion}
        />
      }
    >
      <View style={styles.header}>
        <View style={styles.headerText}>
          {/* En español la fecha es larga («Miércoles, 30 de septiembre»): encoge en vez de empujar la etiqueta de nivel fuera de la pantalla. */}
          <Text
            style={[styles.heading, { color: colors.text }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {dateLabel()}
          </Text>
        </View>
        {today ? (
          <Badge label={`HSK ${today.profile.current_level ?? 1}`} />
        ) : null}
      </View>

      {error ? <ErrorBanner message={error} onRetry={load} /> : null}

      {today ? (
        <>
          {today.level_up && !levelUpSeen ? (
            <Card style={[styles.examBanner, { backgroundColor: colors.gold + '1F', borderColor: colors.gold + '55' }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>{`Has subido a HSK ${today.level_up.to}`}</Text>
              <Text style={[styles.taskSub, { color: colors.textMuted }]}>
                {`Has asentado el ${Math.round(LEVEL_UP_WORD_RATIO * 100)} % de las palabras de HSK ${today.level_up.from} y has visto toda su gramática. Ya tienes el mazo de HSK ${today.level_up.to}: las palabras nuevas salen de ahí.`}
              </Text>
              <Button
                label="Entendido"
                onPress={() => {
                  setLevelUpSeen(true);
                  void getData().level.acknowledgeLevelUp().catch(() => undefined);
                }}
              />
            </Card>
          ) : null}

          {examInProgress ? (
            <Card style={[styles.examBanner, { backgroundColor: colors.vermilion + '12', borderColor: colors.vermilion + '33' }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Tienes un simulacro a medias</Text>
              <Text style={[styles.taskSub, { color: colors.textMuted }]}>
                {`HSK ${examInProgress.level}, forma ${examInProgress.form_code}. El reloj sigue corriendo: si se acaba el tiempo de una parte, pasarás a la siguiente.`}
              </Text>
              <Button label="Reanudar simulacro" onPress={() => router.push(`/exam/${examInProgress.form_code}?level=${examInProgress.level}`)} />
            </Card>
          ) : null}

          <ActiveSessionBanner
            snapshot={sessionSnapshot}
            onContinue={() => router.push('/cards')}
            onDiscard={() => {
              void clearReviewSession().then(() => setSessionSnapshot(null));
            }}
          />

          <Reveal index={0}>
            <View style={[styles.hero, { backgroundColor: colors.vermilion }]}>
              <View style={styles.heroTop}>
                <View style={styles.heroCopy}>
                  {/* El primer día no hay racha que enseñar: «0 días · Récord: 0» desanimaba. */}
                  <Text style={[styles.heroLabel, { color: colors.onAccentMuted }]}>
                    {firstDay ? 'Tu primer día' : 'Racha actual'}
                  </Text>
                  <Text style={[styles.heroMetric, { color: colors.onAccent }]}>
                    {firstDay
                      ? 'Empieza hoy tu racha'
                      : `${streak.current} ${streak.current === 1 ? 'día' : 'días'} de racha`}
                  </Text>
                  {firstDay ? null : (
                    <Text style={[styles.heroMuted, { color: colors.onAccentMuted }]}>
                      {`Récord: ${streak.longest} ${streak.longest === 1 ? 'día' : 'días'}`}
                    </Text>
                  )}
                </View>
                <View style={[styles.heroIcon, { backgroundColor: colors.onAccent + '1F' }]}>
                  <Ionicons name="flame" size={24} color={colors.gold} />
                </View>
              </View>

              <View style={[styles.heroDivider, { backgroundColor: colors.onAccent + '33' }]} />

              <Text style={[styles.heroMuted, { color: colors.onAccentMuted }]}>
                {`${blocksDone} de ${blocks} bloques completados hoy`}
              </Text>
              <ProgressRing
                segments={blocks}
                completed={blocksDone}
                fillColor={colors.onAccent}
                trackColor={colors.onAccent + '33'}
              />
            </View>
          </Reveal>

          <Reveal index={1}>
            {allDone ? (
              <Card style={styles.completedCard}>
                <View style={styles.completedHeader}>
                  <Ionicons name="checkmark-circle" size={44} color={colors.gold} />
                  <Text style={[styles.completedTitle, { color: colors.text }]}>
                    ¡Sesión completada! Bien hecho.
                  </Text>
                  <Text style={[styles.completedSub, { color: colors.textMuted }]}>
                    Has cumplido todos los objetivos de hoy. ¿Quieres practicar más?
                  </Text>
                </View>
                <View style={styles.extraPracticeRow}>
                  <Button label="Repaso rápido" variant="outline" onPress={() => router.push('/cards')} />
                  <Button label="Lectura libre" variant="outline" onPress={() => openInTab('/practice/readings', router)} />
                  <Button label="Ver gramática" variant="outline" onPress={() => openInTab('/library/grammar', router)} />
                </View>
              </Card>
            ) : (
              <Card>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Tu plan de hoy</Text>

                {tasks.map((task, index) => (
                  <View key={task.key}>
                    {index > 0 ? (
                      <View style={[styles.taskDivider, { backgroundColor: colors.border }]} />
                    ) : null}

                    <View
                      style={[
                        styles.task,
                        task.status === 'unavailable' ? styles.unavailableTask : null,
                      ]}
                    >
                      <View style={styles.taskHead}>
                        <View
                          style={[
                            styles.taskIcon,
                            {
                              backgroundColor:
                                (task.status === 'unavailable'
                                  ? colors.textMuted
                                  : task.done
                                    ? colors.gold
                                    : colors.vermilion) + '1A',
                            },
                          ]}
                        >
                          <Ionicons
                            name={task.icon}
                            size={20}
                            color={
                              task.status === 'unavailable'
                                ? colors.textMuted
                                : task.done
                                  ? colors.gold
                                  : colors.vermilion
                            }
                          />
                        </View>
                        <View style={styles.taskText}>
                          <Text
                            style={[
                              styles.taskPrimary,
                              { color: task.status === 'unavailable' ? colors.textMuted : colors.text },
                            ]}
                          >
                            {task.primary}
                          </Text>
                          {task.unitTitle ? (
                            <Text style={[styles.taskSub, { color: colors.text }]}>{task.unitTitle}</Text>
                          ) : null}
                          {task.unitTitleEs ? (
                            <Text style={[styles.taskSub, { color: colors.text }]}>{task.unitTitleEs}</Text>
                          ) : null}
                          {task.unitProgress ? (
                            <Text style={[styles.taskSub, { color: colors.textMuted }]}>{task.unitProgress}</Text>
                          ) : null}
                          {task.sub ? (
                            <Text style={[styles.taskSub, { color: colors.textMuted }]}>{task.sub}</Text>
                          ) : null}
                          {task.why.map((reason, reasonIndex) => (
                            <Text key={`${task.key}-reason-${reasonIndex}`} style={[styles.taskSub, { color: colors.textMuted }]}> 
                              {reason}
                            </Text>
                          ))}
                        </View>
                        {task.status === 'ready' && task.done ? (
                          <Ionicons name="checkmark-circle" size={22} color={colors.gold} />
                        ) : null}
                      </View>

                      {task.status === 'ready' ? (
                        <>
                          <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
                            <View
                              style={[
                                styles.progressFill,
                                { backgroundColor: colors.vermilion, width: task.width },
                              ]}
                            />
                          </View>

                          <Button
                            label={task.done ? 'Hecho' : task.cta ?? 'Empezar'}
                            variant={task.done ? 'outline' : task.key === nextPendingKey ? 'primary' : 'outline'}
                            onPress={task.go ?? (() => undefined)}
                            disabled={task.done}
                          />
                        </>
                      ) : null}
                    </View>
                  </View>
                ))}
              </Card>
            )}
          </Reveal>

          {/* Expresión no está en el plan (no cuenta para la racha), pero Hoy la ofrece. */}
          <Reveal index={2}>
            <Card style={{ gap: tokens.spacing.sm }}>
              <Text style={[styles.taskSub, { color: colors.textMuted }]}>Si te sobra tiempo</Text>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Expresión</Text>
              <Text style={[styles.taskSub, { color: colors.textMuted }]}>
                Escribe caracteres a mano y responde en situaciones. No cuenta para la racha.
              </Text>
              <Button label="Abrir Expresión" variant="outline" onPress={() => openInTab('/practice/expression', router)} />
            </Card>
          </Reveal>

          <Reveal index={3}>
            <Card style={{ gap: tokens.spacing.sm }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Progreso real</Text>
                <Button
                  label="Ver analítica"
                  variant="outline"
                  onPress={() => openInTab('/you/progress', router)}
                />
              </View>
              <Text style={[styles.taskSub, { color: colors.textMuted }]}>
                Retención observada, dominio por habilidad y velocidad de lectura.
              </Text>
            </Card>
          </Reveal>

          <Reveal index={4}>
            <Card>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Estado de las tarjetas</Text>
              <StatusBarChart byStatus={cards} total={cardTotal} />
            </Card>
          </Reveal>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  examBanner: { gap: tokens.spacing.sm },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacing.md,
  },
  headerText: { flex: 1, gap: tokens.spacing.xs },
  heading: { fontSize: tokens.fontSize.xl, fontWeight: '700' },

  hero: {
    borderRadius: tokens.radius.xl,
    padding: tokens.spacing.xl,
    gap: tokens.spacing.sm,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: tokens.spacing.md,
  },
  heroCopy: { gap: tokens.spacing.xs, flexShrink: 1 },
  heroLabel: {
    fontSize: tokens.fontSize.xs,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  heroMetric: { fontSize: tokens.fontSize.xl, fontWeight: '700' },
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: tokens.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroMuted: { fontSize: tokens.fontSize.sm },
  heroDivider: { height: StyleSheet.hairlineWidth, marginVertical: tokens.spacing.sm },

  sectionTitle: { fontSize: tokens.fontSize.md, fontWeight: '600' },

  task: { gap: tokens.spacing.sm, paddingVertical: tokens.spacing.sm },
  unavailableTask: { opacity: 0.72 },
  taskDivider: { height: StyleSheet.hairlineWidth, marginTop: tokens.spacing.sm },
  taskHead: { flexDirection: 'row', alignItems: 'center', gap: tokens.spacing.md },
  taskIcon: {
    width: 40,
    height: 40,
    borderRadius: tokens.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskText: { flex: 1, gap: 2 },
  taskPrimary: { fontSize: tokens.fontSize.md, fontWeight: '700' },
  taskSub: { fontSize: tokens.fontSize.sm },

  progressTrack: { height: 6, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },

  completedCard: {
    paddingVertical: tokens.spacing.xl,
    gap: tokens.spacing.lg,
    alignItems: 'center',
  },
  completedHeader: {
    alignItems: 'center',
    gap: tokens.spacing.xs,
  },
  completedTitle: {
    fontSize: tokens.fontSize.lg,
    fontWeight: '700',
    textAlign: 'center',
  },
  completedSub: {
    fontSize: tokens.fontSize.sm,
    textAlign: 'center',
  },
  extraPracticeRow: {
    gap: tokens.spacing.sm,
    width: '100%',
  },

  skeleton: { borderRadius: tokens.radius.sm },
  skeletonHero: { height: 168, borderRadius: tokens.radius.xl },
  skeletonCard: {
    height: 220,
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
  },
});
