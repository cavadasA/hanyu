import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { ExamRunner } from '../../src/exam/ExamRunner';
import { examDefaultLevel, parseExamLevel } from '../../src/exam/examModel';
import { findExamInProgress } from '../../src/exam/examProgressStore';
import { getData } from '../../src/lib/data';
import { OFFERED_LEVELS } from '../../src/onboarding/placement';
import { useSession } from '../../src/session/SessionProvider';

/**
 * `/exam/next?level=3`: la primera forma de HSK 3 que el alumno no ha hecho; `/exam/B?level=1`:
 * esa forma. Sin `level`, el del simulacro a medias (y esa forma), si hay uno; si no, el del
 * examen que prepara o su nivel actual.
 *
 * Fuera de (app): sin barra de pestañas durante el examen. Antes, un toque en «Hoy» a
 * mitad del 听力 sacaba del examen sin aviso.
 */
export default function ExamRoute() {
  const { form, level: levelParam } = useLocalSearchParams<{ form?: string; level?: string }>();
  const { session, loading } = useSession();
  const fromRoute = parseExamLevel(levelParam, OFFERED_LEVELS);
  const [level, setLevel] = useState<number | null>(fromRoute);
  // La forma del simulacro a medias, cuando la ruta no dice nivel ni forma.
  const [resumeForm, setResumeForm] = useState<string | null>(null);
  const userId = session?.user?.id ?? null;

  useEffect(() => {
    if (fromRoute !== null) {
      setLevel(fromRoute);
      return;
    }
    if (!userId) return;
    let cancelled = false;
    Promise.all([
      getData().settings.getSettings().catch(() => null),
      !form || form === 'next' ? findExamInProgress(userId).catch(() => null) : Promise.resolve(null),
    ]).then(([settings, inProgress]) => {
      if (cancelled) return;
      const chosen = examDefaultLevel(settings as Parameters<typeof examDefaultLevel>[0], OFFERED_LEVELS, inProgress);
      setResumeForm(inProgress && inProgress.level === chosen ? inProgress.form_code : null);
      setLevel(chosen);
    });
    return () => {
      cancelled = true;
    };
  }, [form, fromRoute, userId]);

  if (loading || (session && level === null)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }
  if (!session) return <Redirect href="/sign-in" />;

  const formCode = !form || form === 'next' ? resumeForm : form;
  return <ExamRunner key={`${level}-${formCode}`} formCode={formCode} level={level!} />;
}
