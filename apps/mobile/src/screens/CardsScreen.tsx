import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { openInTab } from '../navigation/openInTab';
import { Ionicons } from '@expo/vector-icons';
import { randomUUID } from 'expo-crypto';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  toUserMessage,
  type FlashcardStats,
  type StudyMode,
  type VersionedCard,
} from '@hanyu/data';
import {
  cardPhase,
  previewIntervals,
  previewSessionRequeue,
  schedulingParams,
  shouldRequeueInSession,
  type Grade,
} from '@hanyu/domain';
import { getData } from '../lib/data';
import {
  clearReviewSession,
  loadReviewSession,
  saveReviewSession,
  type ReviewSessionSnapshot,
} from '../lib/reviewSessionStore';
import { useSessionTimer } from '../lib/useSessionTimer';
import { useOfflineReview } from '../offline/OfflineReviewProvider';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { CardStatusBadge } from '../ui/CardStatusBadge';
import { EmptyState } from '../ui/EmptyState';
import { ErrorBanner } from '../ui/ErrorBanner';
import { FlashCardView, type ReviewSkill } from '../ui/FlashCardView';
import { ActiveSessionBanner } from '../ui/ActiveSessionBanner';
import { Screen } from '../ui/Screen';
import { LinkRow, SettingsGroup } from '../ui/SettingsGroup';
import { Segmented, type SegmentedOption } from '../ui/Segmented';
import { StatusBarChart } from '../ui/StatusBarChart';
import { useReloadOnReturn } from '../lib/useReloadOnReturn';
import { useRequestedStudyMode } from '../lib/useRequestedStudyMode';

const MOTION_DISABLED = process.env.NODE_ENV === 'test';
const EASE = Easing.bezier(0.25, 0.1, 0.25, 1);

// La práctica libre no es un modo del selector: se entra desde el estado vacío
// y la sesión la lleva `sessionOverride`.
const STUDY_MODES: StudyMode[] = ['learn', 'review', 'exam'];
const STUDY_MODE_LABELS: Record<StudyMode, string> = {
  learn: 'Aprender',
  review: 'Repasar',
  // «Examen» se confundía con el simulacro HSK de Práctica (UX-08).
  exam: 'Con tiempo',
  practice: 'Práctica libre',
};
// Cuántas nuevas da «Aprender más» cuando ya se ha llegado al tope del día.
const EXTRA_NEW_WORDS = 5;
const STUDY_MODE_OPTIONS: SegmentedOption<StudyMode>[] = STUDY_MODES.map((value) => ({
  value,
  label: STUDY_MODE_LABELS[value],
}));
const SKILLS: ReviewSkill[] = ['recognition', 'recall', 'listening', 'reading'];
const SKILL_LABELS: Record<ReviewSkill, string> = {
  recognition: 'Entender',
  recall: 'Recordar',
  listening: 'Escuchar',
  reading: 'Leer',
};
const SKILL_OPTIONS: SegmentedOption<ReviewSkill>[] = SKILLS.map((value) => ({
  value,
  label: SKILL_LABELS[value],
}));

const STUDY_MODE_DESCRIPTIONS: Record<StudyMode, string> = {
  learn: 'Presenta palabras nuevas con audio, pinyin y guía de trazos',
  review: 'Repasa lo pendiente con repetición espaciada (FSRS)',
  exam: 'Tarjetas con tiempo y sin pistas para medir lo que recuerdas. No es el simulacro HSK: ese está en Práctica.',
  practice: 'Lo que ya has estudiado, sin cambiar tu calendario de repasos',
};

const SKILL_DESCRIPTIONS: Record<ReviewSkill, string> = {
  recognition: 'Entender: hanzi → significado y pinyin',
  recall: 'Recordar: significado → escribe hanzi y pinyin',
  listening: 'Escuchar: audio → identifica el hanzi',
  reading: 'Leer: comprensión de la frase y gramática',
};

type ScreenPhase = 'pre-session' | 'reviewing' | 'complete';
interface UndoEntry {
  card: VersionedCard;
  previousIndex: number;
  grade: Grade;
  reviewId: string;
  requeued: boolean;
}

interface SessionStats {
  reviewed: number;
  correct: number;
  again: number;
}

export default function CardsScreen() {
  const { colors } = useTheme();
  const { service, ready, requestRetention, sync } = useOfflineReview();
  const router = useRouter();
  const { deckId, deckName, mode: requestedMode, start, resume, at } = useLocalSearchParams<{
    deckId?: string;
    deckName?: string;
    mode?: string;
    start?: string;
    resume?: string;
    at?: string;
  }>();
  const focusedDeckId = typeof deckId === 'string' && deckId.length > 0 ? deckId : null;

  const [phase, setPhase] = useState<ScreenPhase>('pre-session');
  const [allDueCards, setAllDueCards] = useState<VersionedCard[]>([]);
  const [activeCards, setActiveCards] = useState<VersionedCard[]>([]);
  const [deckSize, setDeckSize] = useState<number | null>(null);
  const [byStatus, setByStatus] = useState<FlashcardStats['by_status']>({});
  const [deckTotal, setDeckTotal] = useState(0);

  const [index, setIndex] = useState(0);
  const [studyMode, setStudyMode] = useState<StudyMode>('review');
  // Una sesión que no sale de la cola del selector: la práctica libre o
  // «Aprender N más». Se olvida en cuanto se vuelve a cargar la cola.
  const [sessionOverride, setSessionOverride] = useState<StudyMode | null>(null);
  const sessionMode: StudyMode = sessionOverride ?? studyMode;
  const [skill, setSkill] = useState<ReviewSkill>('recognition');
  const [revealed, setRevealed] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [pendingGrade, setPendingGrade] = useState<Grade | null>(null);
  const [retryGrade, setRetryGrade] = useState<Grade | null>(null);
  const [error, setError] = useState('');
  const [swiping, setSwiping] = useState(false);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [stats, setStats] = useState<SessionStats>({ reviewed: 0, correct: 0, again: 0 });
  const [resumable, setResumable] = useState<ReviewSessionSnapshot | null>(null);
  // Un aviso que no es un error: «esa sesión ya no se puede retomar».
  const [notice, setNotice] = useState('');
  // Se llegó desde el plan de Hoy con «Empezar»: si no hay nada, se ofrece volver.
  const [fromPlan, setFromPlan] = useState(false);
  // El mazo de la sesión en curso. Al retomar es el de la sesión guardada, no el
  // de la ruta: así se sigue guardando con su mazo.
  const sessionDeckId = useRef<string | null>(focusedDeckId);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const timer = useSessionTimer();
  const sessionId = useRef<string | null>(null);
  const sessionStartedAt = useRef(Date.now());
  const cardStartedAt = useRef(Date.now());
  const scheduling = useMemo(
    () => schedulingParams({ request_retention: requestRetention }),
    [requestRetention],
  );
  const previewNow = useMemo(
    () => new Date(),
    [phase, index, requestRetention],
  );
  const currentCard = activeCards[index];
  const currentIntervals = useMemo(
    () => currentCard ? previewIntervals(currentCard.scheduling, previewNow, scheduling) : undefined,
    [currentCard, previewNow, scheduling],
  );

  // Lo que decide rate() al valorar, calculado antes para que los botones no
  // prometan un intervalo que la sesión no va a esperar.
  const currentReturns = useMemo(() => {
    if (!currentCard) return undefined;
    const shown = activeCards.reduce((count, entry) => (entry.id === currentCard.id ? count + 1 : count), 0);
    if (sessionMode === 'practice') {
      return { again: shown < 2 };
    }
    if (!updatesSchedule(sessionMode)) return undefined;
    return previewSessionRequeue(currentCard.scheduling, previewNow, scheduling, shown);
  }, [activeCards, currentCard, previewNow, scheduling, sessionMode]);

  const loadSeq = useRef(0);

  const load = useCallback(async (
    selectedSkill?: unknown,
    selectedMode?: unknown,
  ) => {
    const validSkill: ReviewSkill =
      typeof selectedSkill === 'string' && SKILLS.includes(selectedSkill as ReviewSkill)
        ? (selectedSkill as ReviewSkill)
        : skill;
    const validMode: StudyMode =
      typeof selectedMode === 'string' && STUDY_MODES.includes(selectedMode as StudyMode)
        ? (selectedMode as StudyMode)
        : studyMode;
    const seq = ++loadSeq.current;
    setLoading(true);
    setError('');

    try {
      // El servicio offline es el único puerto de lectura y de escritura de
      // tarjetas. Si no está listo, se espera: caer al repositorio directo
      // recrearía los dos caminos con semánticas distintas que este plan
      // elimina.
      if (!service || !ready) {
        return;
      }

      const cards = await service.loadQueue(validSkill, focusedDeckId, validMode);
      if (seq !== loadSeq.current) return;
      if (service.lastQueueError) {
        setError(toUserMessage(new Error(service.lastQueueError)));
      }
      setAllDueCards(cards);
      setSessionOverride(null);
      // Sin mazo, el tamaño llega del dashboard justo después: no se borra el
      // que ya había, o la pantalla entera cae al spinner mientras tanto.
      if (focusedDeckId) setDeckSize(service.lastDeckSize);
      setIndex(0);
      setReviewed(0);
      setRevealed(false);
      setPhase('pre-session');
      setRetryGrade(null);
      setPendingGrade(null);
      setSwiping(false);
      setUndoStack([]);
      setStats({ reviewed: 0, correct: 0, again: 0 });

      const data = getData();
      try {
        const dashboard = await data.stats.getDashboard();
        if (seq !== loadSeq.current) return;
        setByStatus(dashboard.cards?.by_status ?? {});
        if (!focusedDeckId) {
          setDeckSize(dashboard.cards?.total ?? 0);
        }
        setDeckTotal(dashboard.cards?.total ?? 0);
      } catch {
        // non-blocking for cards load
      }
    } catch (caught) {
      if (seq === loadSeq.current) {
        setError(toUserMessage(caught));
      }
    } finally {
      if (seq === loadSeq.current) {
        setLoading(false);
        if (service && ready) setLoadedOnce(true);
      }
    }
  }, [focusedDeckId, ready, service, skill, studyMode]);

  useEffect(() => {
    // Empezar o retomar cambia el modo y la habilidad: eso no debe recargar la cola
    // del selector y sacar de la sesión que acaba de empezar.
    if (phaseRef.current === 'reviewing') return;
    void load();
  }, [load]);
  useRequestedStudyMode(setStudyMode);

  // Hoy pide empezar el paso (`start`) o retomar la sesión guardada (`resume`), en
  // un solo toque. `at` cambia en cada pulsación: cada petición se atiende una vez.
  const handledRequest = useRef<string | null>(null);
  useEffect(() => {
    if (!service || !ready || !at || handledRequest.current === at) return;
    if (resume === '1') {
      handledRequest.current = at;
      void loadReviewSession().then((snapshot) => {
        if (snapshot) void resumeSaved(snapshot);
      });
    } else if (start === '1' && (requestedMode === 'learn' || requestedMode === 'review')) {
      handledRequest.current = at;
      void startFromPlan(requestedMode);
    }
    // Sólo cuando llega una petición nueva.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service, ready, at, resume, start, requestedMode]);
  useReloadOnReturn(phase, load);

  useEffect(() => {
    void loadReviewSession().then(setResumable);
  }, []);

  const contentAnim = useRef(new Animated.Value(MOTION_DISABLED ? 1 : 0)).current;
  const badgeAnim = useRef(new Animated.Value(MOTION_DISABLED ? 1 : 0)).current;
  const reviewEntrance = useRef(new Animated.Value(MOTION_DISABLED ? 1 : 0)).current;
  const reduceMotion = useRef(false);

  useEffect(() => {
    if (MOTION_DISABLED) return;
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) reduceMotion.current = enabled;
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);

  const dueCount = allDueCards.length;

  // El contenido sólo entra desde cero la primera vez. Al cambiar de modo o
  // habilidad se queda donde está: sólo se atenúa si la carga tarda de verdad,
  // y vuelve desde donde esté, sin pasar por transparente.
  const contentShown = useRef(false);
  useEffect(() => {
    if (phase !== 'pre-session') return;
    if (MOTION_DISABLED || reduceMotion.current) {
      contentAnim.setValue(1);
      return;
    }
    if (loading) {
      if (!contentShown.current) return;
      const dim = Animated.timing(contentAnim, {
        toValue: 0.6,
        duration: 160,
        delay: 250,
        easing: EASE,
        useNativeDriver: true,
      });
      dim.start();
      return () => dim.stop();
    }
    if (!contentShown.current) contentAnim.setValue(0);
    contentShown.current = true;
    const show = Animated.timing(contentAnim, {
      toValue: 1,
      duration: 220,
      easing: EASE,
      useNativeDriver: true,
    });
    show.start();
    return () => show.stop();
  }, [loading, phase, contentAnim]);

  useEffect(() => {
    if (MOTION_DISABLED || reduceMotion.current) {
      badgeAnim.setValue(dueCount > 0 ? 1 : 0);
      return;
    }
    Animated.timing(badgeAnim, {
      toValue: dueCount > 0 ? 1 : 0,
      duration: 180,
      easing: EASE,
      useNativeDriver: true,
    }).start();
  }, [dueCount, badgeAnim]);

  useEffect(() => {
    if (phase !== 'reviewing') return;
    if (MOTION_DISABLED || reduceMotion.current) {
      reviewEntrance.setValue(1);
      return;
    }
    reviewEntrance.setValue(0);
    Animated.timing(reviewEntrance, {
      toValue: 1,
      duration: 200,
      easing: EASE,
      useNativeDriver: true,
    }).start();
  }, [phase, reviewEntrance]);

  function startReview() {
    beginSession(allDueCards, studyMode);
  }

  function beginSession(sessionCards: VersionedCard[], mode: StudyMode) {
    // Una carga del selector que siga en marcha ya no manda: al llegar, devolvería
    // la pantalla al selector con la sesión empezada.
    loadSeq.current += 1;
    sessionDeckId.current = focusedDeckId;
    setNotice('');
    setSessionOverride(mode === studyMode ? null : mode);
    setActiveCards(sessionCards);
    setIndex(0);
    setReviewed(0);
    setRevealed(false);
    setUndoStack([]);
    setStats({ reviewed: 0, correct: 0, again: 0 });
    sessionStartedAt.current = Date.now();
    cardStartedAt.current = Date.now();
    sessionId.current = randomUUID();
    if (isTimed(mode)) {
      timer.start();
    }
    setPhase('reviewing');
    if (!isResumable(mode)) return;
    void saveReviewSession({
      session_id: sessionId.current,
      deck_id: sessionDeckId.current,
      card_ids: sessionCards.map((card) => card.id),
      index: 0,
      mode,
      skill,
      started_at: sessionStartedAt.current,
      reviewed: 0,
      stats: { reviewed: 0, correct: 0, again: 0 },
    });
  }

  // Las colas que no salen del selector se piden al pulsar y la sesión empieza
  // sin pasar por el resumen.
  async function startExtraSession(mode: StudyMode) {
    if (!service || loading) return;
    setLoading(true);
    setError('');
    try {
      const cards = mode === 'learn'
        ? await service.loadQueue(skill, focusedDeckId, 'learn', { extraNew: EXTRA_NEW_WORDS })
        : await service.loadQueue(skill, focusedDeckId, mode);
      if (service.lastQueueError) {
        setError(toUserMessage(new Error(service.lastQueueError)));
        return;
      }
      if (cards.length === 0) {
        setError(mode === 'learn'
          ? 'No quedan palabras nuevas en tus mazos.'
          : 'Aún no has estudiado palabras que practicar. Empieza por Aprender.');
        return;
      }
      beginSession(cards, mode);
    } catch (caught) {
      setError(toUserMessage(caught));
    } finally {
      setLoading(false);
    }
  }

  // Desde Hoy: la cola del paso, y la primera tarjeta sin pasar por el selector.
  async function startFromPlan(mode: StudyMode) {
    if (!service) return;
    loadSeq.current += 1;
    setStudyMode(mode);
    setFromPlan(true);
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const cards = await service.loadQueue(skill, focusedDeckId, mode);
      if (service.lastQueueError) setError(toUserMessage(new Error(service.lastQueueError)));
      setAllDueCards(cards);
      // Con la cola vacía se queda en el selector, que explica qué hacer ahora.
      if (cards.length > 0) beginSession(cards, mode);
    } catch (caught) {
      setError(toUserMessage(caught));
    } finally {
      setLoading(false);
      setLoadedOnce(true);
    }
  }

  // La cola se pide con el modo, la habilidad y el mazo de la sesión guardada. Con
  // la del selector (Repasar / Entender al abrir), una sesión de Aprender o de
  // Escuchar no encontraba sus tarjetas y se borraba.
  async function resumeSaved(snapshot: ReviewSessionSnapshot) {
    if (!service) return;
    setLoading(true);
    setError('');
    try {
      const available = await service.loadQueue(
        savedSkillOf(snapshot),
        snapshot.deck_id,
        savedStudyModeOf(snapshot),
      );
      // Lo ya calificado en esta sesión no vuelve en la cola (en Aprender ya no
      // es nuevo), pero la sesión lo dejó para el final: se lee de la caché.
      const queued = new Set(available.map((entry) => entry.id));
      const missing = [...new Set(ratedInSession(snapshot))].filter((id) => !queued.has(id));
      const cached = missing.length > 0 ? await service.loadCachedCards(missing) : [];
      resumeSession(snapshot, [...available, ...cached]);
    } catch (caught) {
      setError(toUserMessage(caught));
    } finally {
      setLoading(false);
      setLoadedOnce(true);
    }
  }

  function resumeSession(snapshot: ReviewSessionSnapshot, available: VersionedCard[]) {
    // Sólo lo que sigue pendiente: lo hecho en otro dispositivo ya no está en la cola.
    const byId = new Map(available.map((entry) => [entry.id, entry]));
    const kept = snapshot.card_ids
      .map((id, position) => ({ entry: byId.get(id), position }))
      .filter((item): item is { entry: VersionedCard; position: number } => Boolean(item.entry));
    const queue = kept.map((item) => item.entry);
    const pending = kept.some((item) => item.position >= snapshot.index);

    if (!pending) {
      void clearReviewSession();
      setResumable(null);
      setNotice('Esa sesión ya no se puede retomar: sus tarjetas ya no están pendientes, quizá porque las terminaste en otro dispositivo.');
      return;
    }

    loadSeq.current += 1;
    sessionDeckId.current = snapshot.deck_id;
    setNotice('');
    setSessionOverride(null);

    // Se sigue por la misma posición. Buscar la siguiente por su id fallaba si
    // esa tarjeta ya había salido antes en la sesión.
    const nextIndex = kept.filter((item) => item.position < snapshot.index).length;

    setActiveCards(queue);
    setIndex(nextIndex);
    setReviewed(snapshot.reviewed);
    setStats(snapshot.stats);
    const savedStudyMode = savedStudyModeOf(snapshot);
    setStudyMode(savedStudyMode);
    setSkill(savedSkillOf(snapshot));
    setUndoStack([]);
    setRevealed(false);
    sessionId.current = snapshot.session_id;
    sessionStartedAt.current = snapshot.started_at;
    cardStartedAt.current = Date.now();
    if (savedStudyMode !== 'learn') {
      timer.start();
    }
    setPhase('reviewing');
    setResumable(null);
  }

  async function undoLastRating() {
    const lastEntry = undoStack[undoStack.length - 1];
    if (!lastEntry || reviewing || !service) return;

    setReviewing(true);
    setError('');

    try {
      await service.undoRating(lastEntry.reviewId);
    } catch (caught) {
      // La valoración sigue escrita, así que la pantalla no se mueve. Mostrar
      // la tarjeta anterior aquí sería exactamente la mentira que se corrige.
      setError(toUserMessage(caught));
      setReviewing(false);
      return;
    }

    const nextUndoStack = undoStack.slice(0, -1);
    let requeuedIndex = -1;
    if (lastEntry.requeued) {
      for (let candidate = activeCards.length - 1; candidate > lastEntry.previousIndex; candidate -= 1) {
        if (activeCards[candidate]?.id === lastEntry.card.id) {
          requeuedIndex = candidate;
          break;
        }
      }
    }

    const withoutRequeued = requeuedIndex >= 0
      ? activeCards.filter((_, candidate) => candidate !== requeuedIndex)
      : activeCards;
    const nextActiveCards = withoutRequeued.map((entry, candidate) =>
      candidate === lastEntry.previousIndex ? lastEntry.card : entry,
    );
    const nextReviewed = Math.max(0, reviewed - 1);
    const nextStats = {
      reviewed: Math.max(0, stats.reviewed - 1),
      correct: lastEntry.grade === 'good' || lastEntry.grade === 'easy'
        ? Math.max(0, stats.correct - 1)
        : stats.correct,
      again: lastEntry.grade === 'again'
        ? Math.max(0, stats.again - 1)
        : stats.again,
    };

    setReviewing(false);
    setUndoStack(nextUndoStack);
    setActiveCards(nextActiveCards);
    setIndex(lastEntry.previousIndex);
    setReviewed(nextReviewed);
    setStats(nextStats);
    setRevealed(false);
    cardStartedAt.current = Date.now();

    void saveReviewSession({
      session_id: sessionId.current ?? randomUUID(),
      deck_id: sessionDeckId.current,
      card_ids: nextActiveCards.map((card) => card.id),
      index: lastEntry.previousIndex,
      mode: studyMode,
      skill,
      started_at: sessionStartedAt.current,
      reviewed: nextReviewed,
      stats: nextStats,
    });
  }

  async function rate(grade: Grade, timeMs?: number) {
    const current = activeCards[index];
    if (!current || reviewing || !service) {
      return;
    }

    setReviewing(true);
    setPendingGrade(grade);
    setError('');

    let reviewId: string | null = null;
    let ratedCard = current;
    try {
      const elapsedMs = timeMs ?? Date.now() - cardStartedAt.current;
      if (!updatesSchedule(sessionMode)) {
        await getData().events.recordEvent({
          kind: 'exercise_attempted',
          target_kind: 'word',
          target_id: current.word_id,
          skill: current.skill,
          payload: {
            mode: sessionMode,
            grade,
            correct: grade !== 'again',
            time_ms: sessionMode === 'exam' ? elapsedMs : null,
          },
        });
      } else {
        const result = await service.rateCard(current, grade, elapsedMs);
        reviewId = result.reviewId;
        ratedCard = result.card;
      }
    } catch (caught) {
      setError(toUserMessage(caught));
      setRetryGrade(grade);
      setReviewing(false);
      setPendingGrade(null);
      return;
    }

    setRetryGrade(null);
    setReviewing(false);
    setPendingGrade(null);

    const nextReviewed = reviewed + 1;
    setReviewed(nextReviewed);
    const nextStats = {
      reviewed: stats.reviewed + 1,
      correct: stats.correct + (grade === 'good' || grade === 'easy' ? 1 : 0),
      again: stats.again + (grade === 'again' ? 1 : 0),
    };
    setStats(nextStats);

    // Cada aparición de la tarjeta en la sesión es una entrada en activeCards,
    // así que contarlas da las veces que se ha mostrado sin llevar estado
    // aparte: sobrevive a reanudar la sesión y a deshacer, que quitan y ponen
    // esas mismas entradas.
    const shown = activeCards.reduce(
      (count, entry) => (entry.id === current.id ? count + 1 : count),
      0,
    );
    // En la práctica el calendario no se mueve, así que la regla de FSRS no
    // sirve: lo fallado vuelve una vez al final de la sesión.
    const requeueIntraday = sessionMode === 'practice'
      ? grade === 'again' && shown < 2
      : sessionMode !== 'exam' && shouldRequeueInSession({ state: ratedCard.scheduling, shown });
    const nextCards = requeueIntraday ? [...activeCards, ratedCard] : activeCards;

    if (reviewId) {
      setUndoStack((prev) => [
        ...prev.slice(-4),
        { card: current, previousIndex: index, grade, reviewId, requeued: requeueIntraday },
      ]);
    }

    if (index + 1 >= nextCards.length) {
      timer.stop();
      void clearReviewSession();
      setPhase('complete');

      if (sync) {
        void Promise.resolve(sync())
          .then(async () => {
            try {
              const dashboard = await getData().stats.getDashboard();
              setByStatus(dashboard.cards?.by_status ?? {});
              if (!focusedDeckId) {
                setDeckSize(dashboard.cards?.total ?? 0);
              }
              setDeckTotal(dashboard.cards?.total ?? 0);
            } catch {
              // non-blocking
            }
          })
          .catch(() => {
            // non-blocking
          });
      }

      if (sessionMode !== 'learn') {
        try {
          await getData().stats.logTime(Date.now() - sessionStartedAt.current);
        } catch {
          // Study time is not worth blocking the summary for.
        }
      }

      return;
    }

    const nextIndex = index + 1;
    setActiveCards(nextCards);
    setIndex(nextIndex);
    setRevealed(false);
    cardStartedAt.current = Date.now();

    if (!isResumable(sessionMode)) return;
    void saveReviewSession({
      session_id: sessionId.current ?? randomUUID(),
      deck_id: sessionDeckId.current,
      card_ids: nextCards.map((card) => card.id),
      index: nextIndex,
      mode: sessionMode,
      skill,
      started_at: sessionStartedAt.current,
      reviewed: nextReviewed,
      stats: nextStats,
    });
  }

  // La ✕ explica qué pasa con la sesión. Sin nada hecho, se sale al momento.
  function closeSession() {
    const leave = (discard: boolean) => {
      if (discard) {
        void clearReviewSession();
        setResumable(null);
      } else {
        void loadReviewSession().then(setResumable);
      }
      setPhase('pre-session');
    };
    if (reviewed === 0 && index === 0) {
      leave(true);
      return;
    }
    if (!isResumable(sessionMode)) {
      Alert.alert('¿Salir de la práctica?', 'La práctica libre no se guarda: si sales, empezarás otra.', [
        { text: 'Seguir', style: 'cancel' },
        { text: 'Salir', style: 'destructive', onPress: () => leave(true) },
      ]);
      return;
    }
    Alert.alert(
      '¿Salir del repaso?',
      'Si la guardas, podrás seguir por esta tarjeta desde Hoy o desde Repasos. Lo que ya has calificado queda guardado en cualquier caso.',
      [
        { text: 'Seguir', style: 'cancel' },
        { text: 'Guardar y salir', onPress: () => leave(false) },
        { text: 'Descartar la sesión', style: 'destructive', onPress: () => leave(true) },
      ],
    );
  }

  if (loading && !loadedOnce && !allDueCards.length && deckSize === null) {
    return (
      <Screen scroll={false}>
        <ActivityIndicator />
      </Screen>
    );
  }

  // --- PHASE: COMPLETE ---
  if (phase === 'complete') {
    const accuracy = stats.reviewed > 0 ? Math.round((stats.correct / stats.reviewed) * 100) : 100;

    return (
      <Screen>
        <View style={styles.done}>
          <View style={[styles.doneIcon, { backgroundColor: colors.vermilion }]}>
            <Ionicons name="checkmark" size={32} color={colors.onAccent} />
          </View>
          <Text style={[styles.doneTitle, { color: colors.text }]}>
            {sessionMode === 'practice' ? 'Práctica completada' : 'Sesión completada'}
          </Text>
          <Text style={[styles.doneBody, { color: colors.textMuted }]}>
            {sessionMode === 'practice'
              ? `Has practicado ${stats.reviewed} ${stats.reviewed === 1 ? 'tarjeta' : 'tarjetas'}. Tu calendario de repasos no ha cambiado.`
              : `¡Buen trabajo! Has repasado ${stats.reviewed} ${stats.reviewed === 1 ? 'tarjeta' : 'tarjetas'}.`}
          </Text>

          <Card style={styles.statsCard}>
            <View style={styles.statsGrid}>
              <View style={styles.statCell}>
                <Text style={[styles.statValue, { color: colors.text }]}>{stats.reviewed}</Text>
                <Text style={[styles.statLabel, { color: colors.textMuted }]}>Repasadas</Text>
              </View>
              <View style={styles.statCell}>
                <Text style={[styles.statValue, { color: colors.vermilion }]}>{accuracy}%</Text>
                <Text style={[styles.statLabel, { color: colors.textMuted }]}>Aciertos</Text>
              </View>
              {isTimed(sessionMode) ? (
                <View style={styles.statCell}>
                  <Text style={[styles.statValue, { color: colors.text }]}>{timer.formatted}</Text>
                  <Text style={[styles.statLabel, { color: colors.textMuted }]}>Tiempo</Text>
                </View>
              ) : null}
              <View style={styles.statCell}>
                <Text style={[styles.statValue, { color: colors.gold }]}>{stats.again}</Text>
                <Text style={[styles.statLabel, { color: colors.textMuted }]}>Otra vez</Text>
              </View>
            </View>
          </Card>

          <View style={styles.completeActions}>
            {sessionMode === 'practice' ? (
              <Button
                label="Practicar otra vez"
                variant="outline"
                onPress={() => void startExtraSession('practice')}
                disabled={loading}
              />
            ) : (
              <Button
                label="Repasar otra vez"
                variant="outline"
                onPress={() => {
                  if (sync) {
                    void Promise.resolve(sync())
                      .then(() => void load())
                      .catch(() => void load());
                  } else {
                    void load();
                  }
                }}
              />
            )}
            {error ? <ErrorBanner message={error} /> : null}
            <Button
              label="Volver a Hoy"
              variant="primary"
              onPress={() => {
                if (sync) void Promise.resolve(sync()).catch(() => {});
                router.push('/today');
              }}
            />
            {focusedDeckId ? (
              <Button
                label="Volver al mazo"
                variant="secondary"
                onPress={() => openInTab(`/library/decks/${focusedDeckId}`, router)}
              />
            ) : null}
          </View>
        </View>
      </Screen>
    );
  }

  // --- PHASE: PRE-SESSION ---
  if (phase === 'pre-session') {
    return (
      <Screen>
        <View style={styles.header}>
          <Text style={[styles.heading, { color: colors.text }]}>Repasos</Text>
          {dueCount > 0 ? (
            <Animated.View
              style={[
                styles.due,
                {
                  backgroundColor: colors.vermilion + '18',
                  opacity: badgeAnim,
                  transform: [
                    {
                      scale: badgeAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.85, 1],
                      }),
                    },
                  ],
                },
              ]}
            >
              <View style={[styles.dueDot, { backgroundColor: colors.vermilion }]} />
              <Text style={[styles.dueLabel, { color: colors.vermilion }]}>{`${dueCount} pendientes`}</Text>
            </Animated.View>
          ) : null}
        </View>

        {focusedDeckId ? (
          // UX-05: la cola es la de un mazo, y no la del día; se dice antes de empezar.
          <Card style={styles.deckScope}>
            <Text style={[styles.deckScopeText, { color: colors.text }]}>
              {deckName ? `Solo el mazo «${deckName}»` : 'Solo un mazo'}
            </Text>
            <View style={styles.deckScopeActions}>
              <Button
                label="Volver al mazo"
                variant="outline"
                onPress={() => openInTab(`/library/decks/${focusedDeckId}`, router)}
              />
              <Button
                label="Todos los mazos"
                variant="secondary"
                onPress={() => router.setParams({ deckId: undefined, deckName: undefined })}
              />
            </View>
          </Card>
        ) : null}

        {error ? (
          <ErrorBanner message={error} onRetry={() => void load()} />
        ) : null}

        {notice ? (
          <Card>
            <Text accessibilityRole="alert" style={{ color: colors.text }}>{notice}</Text>
          </Card>
        ) : null}

        {resumable ? (
          <ActiveSessionBanner
            snapshot={resumable}
            onContinue={() => void resumeSaved(resumable)}
            onDiscard={() => {
              void clearReviewSession();
              setResumable(null);
            }}
          />
        ) : null}

        <Card>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Modo de estudio</Text>
          <Segmented
            options={STUDY_MODE_OPTIONS}
            value={studyMode}
            onChange={(selectedMode) => {
              setFromPlan(false);
              setStudyMode(selectedMode);
            }}
          />
          <Text style={[styles.modeHint, { color: colors.textMuted }]}>
            {STUDY_MODE_DESCRIPTIONS[studyMode]}
          </Text>

          <Text style={[styles.sectionTitle, styles.skillTitle, { color: colors.text }]}>Habilidad</Text>
          <Segmented
            options={SKILL_OPTIONS}
            value={skill}
            onChange={(selectedSkill) => {
              setSkill(selectedSkill);
            }}
          />
          <Text style={[styles.modeHint, { color: colors.textMuted }]}>
            {SKILL_DESCRIPTIONS[skill]}
          </Text>
        </Card>

        <Animated.View
          style={{
            opacity: contentAnim,
            transform: [
              {
                translateY: contentAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [10, 0],
                }),
              },
            ],
            gap: tokens.spacing.md,
          }}
        >
          {dueCount === 0 ? (
            deckSize === 0 && !focusedDeckId ? (
              <EmptyState
                title="Prepara tu plan de estudio"
                body="Crea el plan de tu nivel y sáltate las palabras que ya reconoces."
                actionLabel="Empezar el diagnóstico"
                onAction={() => router.push('/diagnostic')}
                actionDisabled={loading}
              />
            ) : (
              <>
                <NothingQueued
                  mode={studyMode}
                  loading={loading}
                  onPractice={() => void startExtraSession('practice')}
                  onLearnMore={() => void startExtraSession('learn')}
                  onGoToLearn={() => setStudyMode('learn')}
                />
                {fromPlan ? (
                  <Button label="Volver a Hoy" variant="outline" onPress={() => router.push('/today')} />
                ) : null}
              </>
            )
          ) : (
            <>
              <Button
                label="Empezar sesión"
                variant="primary"
                onPress={startReview}
                disabled={loading}
              />

              <Card>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Estado de las tarjetas</Text>
                <StatusBarChart byStatus={byStatus} total={deckTotal} />
              </Card>
            </>
          )}
        </Animated.View>

        {/* Lo que cambia cómo entran las tarjetas vive donde se repasa (antes, en Tú). */}
        <SettingsGroup>
          <LinkRow label="Ajustes de repaso" onPress={() => router.push('/cards/settings')} />
          <LinkRow label="Tarjetas pausadas" onPress={() => router.push('/cards/paused')} />
        </SettingsGroup>
      </Screen>
    );
  }

  // --- PHASE: REVIEWING ---
  const current = currentCard;
  const next = activeCards[index + 1];
  const counter = activeCards.length
    ? `${Math.min(index + 1, activeCards.length)}/${activeCards.length}`
    : '0/0';
  const progress: `${number}%` = activeCards.length
    ? `${Math.round(Math.min(1, reviewed / activeCards.length) * 100)}%`
    : '0%';

  return (
    <Screen scrollEnabled={!swiping}>
      <Animated.View
        style={{
          flex: 1,
          opacity: reviewEntrance,
          gap: tokens.spacing.md,
        }}
      >
        <View style={styles.reviewHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar la sesión de repaso"
            hitSlop={8}
            onPress={closeSession}
          >
            <Ionicons name="close" size={24} color={colors.textMuted} />
          </Pressable>

          <View style={styles.reviewHeaderCenter}>
            <View style={styles.progressRow}>
              <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
                <View style={[styles.progressFill, { backgroundColor: colors.vermilion, width: progress }]} />
              </View>
              <Text style={[styles.counterLabel, { color: colors.textMuted }]}>{counter}</Text>
            </View>
          </View>

          <View style={styles.reviewHeaderRight}>
            {isTimed(sessionMode) ? (
              <Text style={[styles.timerLabel, { color: colors.textMuted }]}>{timer.formatted}</Text>
            ) : null}
            {undoStack.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Deshacer la última calificación"
                hitSlop={8}
                onPress={() => {
                  void undoLastRating();
                }}
              >
                <Ionicons name="arrow-undo" size={20} color={colors.vermilion} />
              </Pressable>
            ) : null}
          </View>
        </View>

        {sessionMode === 'practice' ? (
          <Text style={[styles.modeHint, { color: colors.textMuted }]}>
            Práctica libre: no cambia tu calendario de repasos
          </Text>
        ) : null}

        {error ? (
          <ErrorBanner
            message={error}
            onRetry={retryGrade === null ? () => void load() : () => rate(retryGrade)}
          />
        ) : null}

        {current ? (
          <>
            <View style={styles.cardHeaderRow}>
              <CardStatusBadge status={cardPhase(current.scheduling, previewNow, scheduling)} />
            </View>
            <View style={styles.stack}>
              {next ? (
                <FlashCardView
                  key={next.id}
                  preview
                  card={next}
                  mode={sessionMode}
                  skill={skill}
                  allowHints={sessionMode !== 'exam'}
                />
              ) : null}
              <FlashCardView
                key={current.id}
                card={current}
                mode={sessionMode}
                skill={skill}
                allowHints={sessionMode !== 'exam'}
                intervals={updatesSchedule(sessionMode) ? currentIntervals : undefined}
                returnsInSession={currentReturns}
                revealed={revealed}
                onReveal={() => setRevealed(true)}
                onRate={rate}
                ratingDisabled={reviewing}
                pendingGrade={pendingGrade}
                onPanActiveChange={setSwiping}
              />
            </View>
            {revealed ? (
              <Text style={[styles.hint, { color: colors.textMuted }]}>
                Desliza a la izquierda para «Otra vez» y a la derecha para «Bien»
              </Text>
            ) : null}
          </>
        ) : null}
      </Animated.View>
    </Screen>
  );
}

/** Sólo Repasar y Aprender escriben en FSRS; Examen y Práctica dejan un evento. */
function updatesSchedule(mode: StudyMode): boolean {
  return mode === 'learn' || mode === 'review';
}

function isTimed(mode: StudyMode): boolean {
  return mode === 'review' || mode === 'exam';
}

/** Lo que no sale de la cola del selector no se puede reconstruir al reanudar. */
/** El modo de una sesión guardada; las antiguas guardaban la habilidad en `mode`. */
function savedStudyModeOf(snapshot: ReviewSessionSnapshot): StudyMode {
  return snapshot.mode === 'learn' || snapshot.mode === 'review' || snapshot.mode === 'exam'
    ? snapshot.mode
    : 'review';
}

/** Las tarjetas que la sesión ya calificó: las que van antes de su posición. */
function ratedInSession(snapshot: ReviewSessionSnapshot): string[] {
  return snapshot.card_ids.slice(0, snapshot.index);
}

function savedSkillOf(snapshot: ReviewSessionSnapshot): ReviewSkill {
  if (snapshot.skill) return snapshot.skill;
  return snapshot.mode === 'recognition' || snapshot.mode === 'recall' ||
    snapshot.mode === 'listening' || snapshot.mode === 'reading'
    ? snapshot.mode
    : 'recognition';
}

function isResumable(mode: StudyMode): boolean {
  return mode !== 'practice';
}

/**
 * La cola del modo elegido está vacía, pero hay mazo: en vez de «vuelve
 * mañana», lo que se puede hacer ahora sin estropear el calendario.
 */
function NothingQueued({
  mode,
  loading,
  onPractice,
  onLearnMore,
  onGoToLearn,
}: {
  mode: StudyMode;
  loading: boolean;
  onPractice(): void;
  onLearnMore(): void;
  onGoToLearn(): void;
}) {
  if (mode === 'learn') {
    return (
      <>
        <EmptyState
          title="Ya tienes tus palabras nuevas de hoy"
          body={`Si te sobra energía, aprende ${EXTRA_NEW_WORDS} más: se repasarán como las demás.`}
        />
        <Button
          label={`Aprender ${EXTRA_NEW_WORDS} palabras más`}
          variant="primary"
          onPress={onLearnMore}
          disabled={loading}
        />
        <Button label="Práctica libre" variant="outline" onPress={onPractice} disabled={loading} />
      </>
    );
  }
  if (mode === 'exam') {
    return (
      <>
        <EmptyState
          title="Aún no hay tarjetas que evaluar"
          body="Este modo usa las palabras que ya has estudiado. Empieza por Aprender."
        />
        <Button label="Aprender palabras nuevas" variant="primary" onPress={onGoToLearn} disabled={loading} />
      </>
    );
  }
  return (
    <>
      <EmptyState
        title="Lo de hoy está repasado"
        body="Si quieres seguir, practica lo que ya sabes sin cambiar tu calendario, o aprende palabras nuevas."
      />
      <Button label="Práctica libre" variant="primary" onPress={onPractice} disabled={loading} />
      <Button label="Aprender palabras nuevas" variant="outline" onPress={onGoToLearn} disabled={loading} />
    </>
  );
}

const styles = StyleSheet.create({
  deckScope: { gap: tokens.spacing.sm },
  deckScopeText: { fontSize: tokens.fontSize.md, fontWeight: '700' },
  deckScopeActions: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.spacing.sm },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacing.md,
  },
  heading: { fontSize: tokens.fontSize.xl, fontWeight: '700' },
  due: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.xs,
    borderRadius: tokens.radius.pill,
    paddingVertical: tokens.spacing.xs,
    paddingHorizontal: tokens.spacing.md,
    minHeight: 32,
  },
  dueDot: { width: 8, height: 8, borderRadius: tokens.radius.pill },
  dueLabel: { fontSize: tokens.fontSize.xs, fontWeight: '700' },

  sectionTitle: { fontSize: tokens.fontSize.sm, fontWeight: '600', marginBottom: tokens.spacing.xs },
  skillTitle: { marginTop: tokens.spacing.md },
  modeHint: {
    fontSize: tokens.fontSize.xs,
    marginTop: tokens.spacing.xs,
    lineHeight: 16,
  },

  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacing.sm,
    paddingBottom: tokens.spacing.xs,
  },
  reviewHeaderCenter: {
    flex: 1,
  },
  reviewHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.sm,
  },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.spacing.sm },
  progressTrack: {
    flex: 1,
    height: 8,
    borderRadius: tokens.radius.pill,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: tokens.radius.pill },
  counterLabel: { fontSize: tokens.fontSize.xs, fontWeight: '700' },
  timerLabel: { fontSize: tokens.fontSize.xs, fontWeight: '600', fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },

  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    marginBottom: tokens.spacing.xs,
  },

  stack: { position: 'relative' },
  hint: { fontSize: tokens.fontSize.xs, textAlign: 'center' },

  done: { alignItems: 'center', gap: tokens.spacing.lg, paddingVertical: tokens.spacing.xl },
  doneIcon: {
    width: 64,
    height: 64,
    borderRadius: tokens.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneTitle: { fontSize: tokens.fontSize.xl, fontWeight: '700' },
  doneBody: { fontSize: tokens.fontSize.sm, textAlign: 'center' },
  statsCard: { width: '100%' },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: tokens.spacing.sm,
  },
  statCell: { alignItems: 'center', gap: 2 },
  statValue: { fontSize: tokens.fontSize.lg, fontWeight: '700' },
  statLabel: { fontSize: tokens.fontSize.xs },
  completeActions: { width: '100%', gap: tokens.spacing.sm },
});
