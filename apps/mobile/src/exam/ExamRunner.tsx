// El simulacro de un nivel (formato 3.0) entero: descarga, 听力 (al ritmo del audio), la
// hoja de respuestas, 阅读, 书写 si el nivel la tiene (HSK 1 no), entrega y resultado. Las
// fases y sus minutos los da la estructura del nivel que entrega get_exam_form.
// Las fases las decide el reloj de pared, no un temporizador que se para en segundo plano.
// Es el modo Exam: sin ayudas, con tiempo y sin tocar ninguna tarjeta.
// Quien acaba antes puede cerrar la hoja de respuestas, 阅读 o 书写 (como en el examen por
// ordenador); 听力 no, porque va al ritmo del audio. El tiempo sobrante no pasa a la siguiente.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { answersByIndex, toUserMessage, type ExamAttempt, type ServedExamForm } from '@hanyu/data';
import { getData } from '../lib/data';
import { closeActivity } from '../navigation/leaveActivity';
import { ErrorBanner } from '../ui/ErrorBanner';
import { useSession } from '../session/SessionProvider';
import { Button } from '../ui/Button';
import { Screen } from '../ui/Screen';
import { useTheme } from '../theme/ThemeProvider';
import { ExamResult } from './ExamResult';
import { clearExamProgress, loadExamProgress, saveExamProgress, type ExamProgress } from './examProgressStore';
import { ListeningSection } from './ListeningSection';
import { examPhases, listeningEndMs, mediaUrls, phaseMinutes, questionKey, questionNumbers, type TimedPhase } from './examModel';
import { BankGroup, EXCLUSIVE_KINDS, HandwriteBlank, ImageChoiceGroup, pickInGroup, SentenceWrite, TextChoice, type Picks } from './parts';
import { useExamDownload } from './useExamDownload';
import { OFFERED_LEVELS } from '../onboarding/placement';

type Phase = 'loading' | 'empty' | 'error' | 'ready' | TimedPhase | 'submitting' | 'result';

const TITLES: Record<TimedPhase, string> = {
  listening: '听力',
  answer_sheet: 'Hoja de respuestas de 听力',
  reading: '阅读',
  writing: '书写',
};
/** Botón para cerrar la fase antes de que acabe su tiempo. 听力 no tiene. */
const LEAVE_SECTION = 'No podrás volver a esta sección.';
type FinishCopy = { label: string; title: string; warning: string; confirm: string };
// Al entregar no hay «sección siguiente»: lo que se pierde es poder cambiar respuestas.
const SUBMIT: FinishCopy = { label: 'Entregar', title: '¿Entregar el simulacro?', warning: 'No podrás cambiar tus respuestas.', confirm: 'Entregar' };
const FINISH_EARLY: Partial<Record<TimedPhase, FinishCopy>> = {
  answer_sheet: { label: 'Pasar a 阅读', title: '¿Pasar ya a 阅读?', warning: LEAVE_SECTION, confirm: 'Pasar' },
  reading: { label: 'Terminar 阅读', title: '¿Terminar 阅读?', warning: LEAVE_SECTION, confirm: 'Terminar' },
};
/** La fase que sigue a otra en el examen de este nivel, o la entrega tras la última. */
const nextOf = (phases: TimedPhase[], phase: TimedPhase): TimedPhase | 'submit' => phases[phases.indexOf(phase) + 1] ?? 'submit';
const finishCopy = (phases: TimedPhase[], phase: TimedPhase): FinishCopy | null =>
  phase === 'listening' ? null : nextOf(phases, phase) === 'submit' ? SUBMIT : FINISH_EARLY[phase] ?? null;

const minutesOf = (form: ServedExamForm, code: string) => form.structure.sections.find(section => section.code === code)?.minutes;

/** «听力 unos 12 min (sin pausas), 3 min de hoja de respuestas y 阅读 20 min…», del nivel. */
function phasesSummary(form: ServedExamForm): string {
  const rest = form.structure.sections
    .filter(section => section.code !== 'listening')
    .map(section => `${section.title} ${section.minutes} min`);
  const last = rest.pop();
  const middle = [`${form.structure.answer_sheet_minutes} min de hoja de respuestas`, ...rest].join(', ');
  return `听力 unos ${minutesOf(form, 'listening')} min (sin pausas), ${middle} y ${last}. Sin pinyin al tocar ni traducción.`;
}

/** Lo que dura el examen sin los datos personales: secciones y hoja de respuestas. */
const totalMinutes = (form: ServedExamForm) =>
  form.structure.sections.reduce((sum, section) => sum + section.minutes, 0) + form.structure.answer_sheet_minutes;

/** «Simulacro HSK N»: cambia de nivel antes de empezar. Cada nivel tiene sus formas. */
function LevelSwitch({ level, onChange }: { level: number; onChange(level: number): void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.levels} accessibilityRole="radiogroup" accessibilityLabel="Nivel del simulacro">
      {OFFERED_LEVELS.map(option => {
        const selected = option === level;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityLabel={`Simulacro HSK ${option}`}
            accessibilityState={{ selected }}
            onPress={() => (selected ? undefined : onChange(option))}
            style={[styles.level, { borderColor: selected ? colors.vermilion : colors.border, backgroundColor: selected ? colors.vermilion : colors.surface }]}
          >
            <Text style={[styles.levelText, { color: selected ? colors.onAccent : colors.text }]}>{`HSK ${option}`}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const clock = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

export function ExamRunner({ formCode, level }: { formCode: string | null; level: number }) {
  const { colors } = useTheme();
  const router = useRouter();
  const userId = useSession().session?.user?.id ?? null;
  const [form, setForm] = useState<ServedExamForm | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [phaseStart, setPhaseStart] = useState(0);
  const [startedAt, setStartedAt] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [picks, setPicks] = useState<Picks>({});
  const [attempt, setAttempt] = useState<ExamAttempt | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Qué falló, para que «Reintentar» repita eso: cargar la forma o entregar.
  const [failed, setFailed] = useState<'load' | 'submit' | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  // Un dedo sobre el lienzo de 书写 2: la página no se desplaza hasta que se levanta.
  const [drawing, setDrawing] = useState(false);
  // Un intento a medias de esta forma, guardado antes de que la app se cerrara.
  const [saved, setSaved] = useState<ExamProgress | null>(null);

  const urls = useMemo(() => (form ? mediaUrls(form) : null), [form]);
  const download = useExamDownload(urls);
  const numbers = useMemo(() => (form ? questionNumbers(form) : {}), [form]);

  useEffect(() => {
    let cancelled = false;
    getData()
      .exam.getExamForm(level, formCode)
      .then(async served => {
        const previous = served && userId ? await loadExamProgress(userId, served.level, served.code) : null;
        if (cancelled) return;
        setForm(served);
        setSaved(previous);
        setPhase(served ? 'ready' : 'empty');
      })
      .catch(reason => {
        if (cancelled) return;
        setError(toUserMessage(reason));
        setFailed('load');
        setPhase('error');
      });
    return () => {
      cancelled = true;
    };
  }, [formCode, level, userId, loadAttempt]);

  const running = phase === 'listening' || phase === 'answer_sheet' || phase === 'reading' || phase === 'writing';
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const interval = setInterval(tick, 500);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') tick();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [running]);

  // Cada respuesta y cada cambio de fase quedan en el dispositivo: si el sistema mata la app,
  // al volver se reanuda donde toque por reloj.
  useEffect(() => {
    if (!running || !form || !userId) return;
    void saveExamProgress(userId, {
      level: form.level,
      form_code: form.code,
      phase: phase as TimedPhase,
      phase_start: phaseStart,
      started_at: startedAt,
      picks,
    });
  }, [running, form, userId, phase, phaseStart, startedAt, picks]);

  const phases = useMemo(() => (form ? examPhases(form.structure) : []), [form]);
  const duration = useCallback(
    (timed: TimedPhase) => {
      if (!form) return 0;
      return timed === 'listening' ? listeningEndMs(form) : phaseMinutes(form.structure, timed) * 60_000;
    },
    [form],
  );

  const submit = useCallback(async () => {
    if (!form) return;
    setPhase('submitting');
    try {
      const graded = await getData().exam.submitExamAttempt({
        level: form.level,
        form_code: form.code,
        scope: 'full',
        started_at: startedAt,
        answers: answersByIndex(form, picks),
      });
      if (userId) await clearExamProgress(userId, form.level, form.code);
      setAttempt(graded);
      setPhase('result');
    } catch (reason) {
      // Lo respondido sigue guardado en el dispositivo: se puede reintentar la entrega.
      setError(toUserMessage(reason));
      setFailed('submit');
      setPhase('error');
    }
  }, [form, picks, startedAt, userId]);

  useEffect(() => {
    if (!running) return;
    const timed = phase as TimedPhase;
    const end = phaseStart + duration(timed);
    if (now < end) return;
    const next = nextOf(phases, timed);
    if (next === 'submit') {
      void submit();
      return;
    }
    // La siguiente fase empieza cuando acabó esta, no cuando se notó: tras un rato en
    // segundo plano, el examen sigue donde tocaría por reloj.
    setPhaseStart(end);
    setPhase(next);
  }, [now, phase, phaseStart, running, duration, submit, phases]);

  const begin = () => {
    const at = Date.now();
    setStartedAt(new Date(at).toISOString());
    setPhaseStart(at);
    setNow(at);
    setPhase('listening');
  };

  const resume = (progress: ExamProgress) => {
    setPicks(progress.picks);
    setStartedAt(progress.started_at);
    setPhaseStart(progress.phase_start);
    setNow(Date.now());
    setPhase(progress.phase);
  };

  const restart = () => {
    Alert.alert('¿Empezar de nuevo?', 'Se descartarán las respuestas del simulacro a medias.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Empezar de nuevo', style: 'destructive', onPress: begin },
    ]);
  };

  // Función normal y no useCallback: así añadirla no cambia la lista de hooks.
  const finishEarly = (timed: TimedPhase) => {
    const copy = finishCopy(phases, timed);
    if (!copy) return;
    Alert.alert(copy.title, copy.warning, [
      { text: 'Seguir', style: 'cancel' },
      {
        text: copy.confirm,
        style: 'destructive',
        onPress: () => {
          const next = nextOf(phases, timed);
          if (next === 'submit') {
            void submit();
            return;
          }
          const at = Date.now();
          setPhaseStart(at);
          setNow(at);
          setPhase(next);
        },
      },
    ]);
  };

  // P4: el simulacro va a pantalla completa, fuera de las pestañas. Salir vuelve a
  // donde se estaba (Hoy o Práctica); desde un enlace directo, a Práctica.
  const leave = () => closeActivity(router, '/practice');

  // Función normal y no useCallback, como finishEarly.
  const confirmExit = () => {
    Alert.alert(
      '¿Salir del simulacro?',
      'Si lo guardas, podrás reanudarlo desde Hoy o desde Práctica. El reloj sigue corriendo mientras estás fuera, como en el examen real.',
      [
        { text: 'Seguir con el examen', style: 'cancel' },
        { text: 'Guardar y salir', onPress: leave },
        {
          text: 'Salir sin guardar',
          style: 'destructive',
          onPress: () => {
            const discard = form && userId ? clearExamProgress(userId, form.level, form.code) : Promise.resolve();
            void discard.then(leave);
          },
        },
      ],
    );
  };

  // Atrás de Android, durante el examen, pregunta como «Salir del simulacro». En iOS
  // el gesto está desactivado en la pila de la raíz.
  const confirmExitRef = useRef(confirmExit);
  confirmExitRef.current = confirmExit;
  useEffect(() => {
    if (!running) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      confirmExitRef.current();
      return true;
    });
    return () => subscription.remove();
  }, [running]);

  const retry = () => {
    setError(null);
    if (failed === 'submit') {
      void submit();
    } else {
      setPhase('loading');
      setLoadAttempt(attempt => attempt + 1);
    }
    setFailed(null);
  };

  const onPick = useCallback((slug: string, index: number, value: number | string | null) => {
    setPicks(previous => {
      const group = form?.content.groups.find(entry => entry.slug === slug);
      return pickInGroup(previous, slug, index, value, group ? EXCLUSIVE_KINDS.includes(group.kind) : false);
    });
  }, [form]);

  if (phase === 'loading') {
    return (
      <Screen scroll={false}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.vermilion} />
          <Text style={{ color: colors.textMuted }}>Preparando el simulacro…</Text>
        </View>
      </Screen>
    );
  }
  const switchLevel = (next: number) => router.replace(`/exam/next?level=${next}`);
  if (phase === 'empty') {
    return (
      <Screen>
        <View style={styles.gap}>
          <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={leave} style={styles.topLink}>
            <Text style={[styles.topLinkText, { color: colors.vermilion }]}>Volver</Text>
          </Pressable>
          <LevelSwitch level={level} onChange={switchLevel} />
          <Text style={{ color: colors.text }}>{`Todavía no hay ninguna forma del simulacro de HSK ${level} publicada.`}</Text>
        </View>
      </Screen>
    );
  }
  if (phase === 'error' || !form) {
    return (
      <Screen>
        <View style={styles.gap}>
          <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={leave} style={styles.topLink}>
            <Text style={[styles.topLinkText, { color: colors.vermilion }]}>Volver</Text>
          </Pressable>
          <Text style={[styles.title, { color: colors.text }]}>
            {failed === 'submit' ? 'No se pudo entregar el simulacro' : 'No se pudo cargar el simulacro'}
          </Text>
          <ErrorBanner message={error ?? 'Algo ha fallado. Inténtalo de nuevo.'} onRetry={retry} />
        </View>
      </Screen>
    );
  }
  if (phase === 'result' && attempt) return <Screen><ExamResult attempt={attempt} onClose={leave} /></Screen>;
  if (phase === 'submitting') return <Screen><Text style={{ color: colors.textMuted }}>Entregando…</Text></Screen>;

  if (phase === 'ready') {
    return (
      <Screen>
        <View style={styles.gap}>
          <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={leave} style={styles.topLink}>
            <Text style={[styles.topLinkText, { color: colors.vermilion }]}>Volver</Text>
          </Pressable>
          {saved ? null : <LevelSwitch level={form.level} onChange={switchLevel} />}
          <Text style={[styles.title, { color: colors.text }]}>{`Simulacro HSK ${form.level} · forma ${form.code}`}</Text>
          <Text style={{ color: colors.textMuted }}>{phasesSummary(form)}</Text>
          <Text style={{ color: colors.text }}>
            {`Ponte auriculares y busca un sitio tranquilo: son unos ${totalMinutes(form)} minutos seguidos.`}
          </Text>
          {form.repeated ? (
            <Text style={{ color: colors.textMuted }}>Ya hiciste esta forma: el resultado no contará como estimación de nivel.</Text>
          ) : null}
          <DownloadCard download={download} />
          {saved ? (
            <>
              <Text style={{ color: colors.text }}>
                Tienes este simulacro a medias, en {TITLES[saved.phase]}. El reloj ha seguido corriendo mientras tanto.
              </Text>
              <Button label="Reanudar" onPress={() => resume(saved)} disabled={!download.ready} />
              <Button label="Empezar de nuevo" variant="outline" onPress={restart} disabled={!download.ready} />
            </>
          ) : (
            <Button label="Empezar" onPress={begin} disabled={!download.ready} />
          )}
        </View>
      </Screen>
    );
  }

  const timed = phase as TimedPhase;
  const remaining = phaseStart + duration(timed) - now;
  const groupsOf = (prefix: string) => form.content.groups.filter(group => group.part.startsWith(prefix));
  const answered = (slug: string, index: number) => picks[slug]?.[index] !== undefined && picks[slug]?.[index] !== null;

  return (
    // Cada fase con su propio desplazamiento: si no, 阅读 y 书写 se abrían a la
    // altura donde había quedado la fase anterior.
    <Screen key={timed} scrollEnabled={!drawing}>
      <View style={styles.gap}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Salir del simulacro"
          onPress={confirmExit}
          style={styles.topLink}
        >
          <Text style={[styles.topLinkText, { color: colors.vermilion }]}>Salir del simulacro</Text>
        </Pressable>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>{TITLES[timed]}</Text>
          <Text style={[styles.clock, { color: colors.text }]}>{clock(remaining)}</Text>
        </View>

        {timed === 'listening' || timed === 'answer_sheet' ? (
          <ListeningSection
            form={form}
            elapsedMs={timed === 'listening' ? now - phaseStart : -1}
            numbers={numbers}
            picks={picks}
            onPick={onPick}
            localUri={download.localUri}
          />
        ) : null}

        {timed === 'reading' ? (
          <>
            <View style={styles.grid}>
              {groupsOf('R').flatMap(group =>
                group.items.map((_, index) => (
                  <Text
                    key={questionKey(group.slug, index)}
                    style={[styles.cell, { borderColor: colors.border, backgroundColor: answered(group.slug, index) ? colors.vermilion : colors.surface, color: answered(group.slug, index) ? colors.onAccent : colors.text }]}
                  >
                    {numbers[questionKey(group.slug, index)]}
                  </Text>
                )),
              )}
            </View>
            {groupsOf('R').map(group => {
              const common = { numbers, picks, onPick };
              switch (group.kind) {
                case 'image_match':
                  return <ImageChoiceGroup key={group.slug} group={group} images={form.media.images} localUri={download.localUri} {...common} />;
                case 'passage_choice':
                  return <TextChoice key={group.slug} group={group} {...common} />;
                case 'bank_match':
                case 'bank_fill':
                  return <BankGroup key={group.slug} group={group} characters={form.media.characters} {...common} />;
                default:
                  throw new Error(`阅读 no tiene partes de tipo ${group.kind}`);
              }
            })}
          </>
        ) : null}

        {timed === 'writing'
          ? groupsOf('W').map(group => {
              const common = { numbers, picks, onPick };
              switch (group.kind) {
                case 'component':
                  return <BankGroup key={group.slug} group={group} characters={form.media.characters} {...common} />;
                case 'handwrite':
                  return <HandwriteBlank key={group.slug} group={group} onDrawingChange={setDrawing} {...common} />;
                case 'sentence':
                  return <SentenceWrite key={group.slug} group={group} {...common} />;
                default:
                  throw new Error(`书写 no tiene partes de tipo ${group.kind}`);
              }
            })
          : null}

        {finishCopy(phases, timed) ? (
          <Button label={finishCopy(phases, timed)!.label} variant="outline" onPress={() => finishEarly(timed)} />
        ) : null}
      </View>
    </Screen>
  );
}

/**
 * El audio y las imágenes se bajan antes de empezar: sin ellos no se puede.
 * Barra, cuántos van y, si falla, por qué y cómo seguir.
 */
function DownloadCard({ download }: { download: ReturnType<typeof useExamDownload> }) {
  const { colors } = useTheme();
  const percent = Math.round(download.progress * 100);
  const title = download.ready
    ? 'Listo para empezar'
    : download.failed ? 'La descarga se ha cortado' : 'Descargando el audio y las imágenes';
  return (
    <View
      style={[styles.download, { borderColor: download.failed ? colors.vermilion : colors.border, backgroundColor: colors.surface }]}
      accessibilityLabel={`${title}. ${download.done} de ${download.total} ficheros`}
    >
      <View style={styles.downloadHead}>
        {download.ready ? (
          <Ionicons name="checkmark-circle" size={20} color={colors.success} />
        ) : download.failed ? (
          <Ionicons name="alert-circle" size={20} color={colors.vermilion} />
        ) : (
          <ActivityIndicator size="small" color={colors.vermilion} />
        )}
        <Text style={[styles.downloadTitle, { color: colors.text }]}>{title}</Text>
      </View>
      {download.ready ? null : (
        <>
          <View
            style={[styles.downloadTrack, { backgroundColor: colors.border }]}
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: percent }}
          >
            <View style={[styles.downloadFill, { width: `${percent}%`, backgroundColor: download.failed ? colors.vermilion : colors.success }]} />
          </View>
          <Text style={{ color: colors.textMuted }}>
            {`${download.done} de ${download.total} ficheros · ${percent} %`}
          </Text>
        </>
      )}
      {download.failed ? (
        <>
          <Text style={{ color: colors.text }}>Sin el audio completo no se puede empezar: comprueba la conexión.</Text>
          <Button label="Reintentar la descarga" variant="outline" onPress={download.retry} />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  download: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 10 },
  downloadHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  downloadTitle: { fontSize: 16, fontWeight: '700' },
  downloadTrack: { height: 8, borderRadius: 999, overflow: 'hidden' },
  downloadFill: { height: '100%', borderRadius: 999 },
  gap: { gap: 16 },
  topLink: { alignSelf: 'flex-start', paddingVertical: 4 },
  topLinkText: { fontSize: 16, fontWeight: '700' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '700' },
  clock: { fontSize: 20, fontVariant: ['tabular-nums'] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  levels: { flexDirection: 'row', gap: 8 },
  level: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  levelText: { fontSize: 15, fontWeight: '600' },
  cell: { width: 34, height: 30, borderWidth: 1, borderRadius: 6, textAlign: 'center', lineHeight: 28, overflow: 'hidden' },
});
