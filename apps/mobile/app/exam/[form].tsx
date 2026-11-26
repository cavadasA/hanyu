import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { ExamRunner } from '../../src/exam/ExamRunner';
import { examDefaultLevel, parseExamLevel } from '../../src/exam/examModel';
import { getData } from '../../src/lib/data';
import { OFFERED_LEVELS } from '../../src/onboarding/placement';
import { useSession } from '../../src/session/SessionProvider';

/**
 * `/exam/next?level=3`: la primera forma de HSK 3 que el alumno no ha hecho; `/exam/B?level=1`:
 * esa forma. Sin `level`, el del examen que prepara o, si no, su nivel actual.
 *
 * Fuera de (app): sin barra de pestañas durante el examen. Antes, un toque en «Hoy» a
 * mitad del 听力 sacaba del examen sin aviso.
 */
export default function ExamRoute() {
  const { form, level: levelParam } = useLocalSearchParams<{ form?: string; level?: string }>();
  const { session, loading } = useSession();
  const fromRoute = parseExamLevel(levelParam, OFFERED_LEVELS);
  const [level, setLevel] = useState<number | null>(fromRoute);

  useEffect(() => {
    if (fromRoute !== null) {
      setLevel(fromRoute);
      return;
    }
    if (!session) return;
    let cancelled = false;
    getData()
      .settings.getSettings()
      .catch(() => null)
      .then(settings => {
        if (!cancelled) setLevel(examDefaultLevel(settings as Parameters<typeof examDefaultLevel>[0], OFFERED_LEVELS));
      });
    return () => {
      cancelled = true;
    };
  }, [fromRoute, session]);

  if (loading || (session && level === null)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }
  if (!session) return <Redirect href="/sign-in" />;

  return <ExamRunner key={`${level}-${form}`} formCode={!form || form === 'next' ? null : form} level={level!} />;
}
