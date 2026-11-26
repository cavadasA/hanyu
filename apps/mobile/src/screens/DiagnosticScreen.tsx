import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { toUserMessage } from '@hanyu/data';
import { getData } from '../lib/data';
import { DiagnosticStep, TARGET_LEVELS, type DiagnosticAnswer } from '../onboarding/DiagnosticStep';
import { ErrorBanner } from '../ui/ErrorBanner';
import { Screen } from '../ui/Screen';

export default function DiagnosticScreen() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      // El plan se crea antes de preguntar nada: si el usuario se salta el
      // diagnóstico, la app ya tiene con qué trabajar.
      await getData().flashcards.createStudyPlan(TARGET_LEVELS);
      setReady(true);
    } catch (caught) {
      setError(toUserMessage(caught));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function finish(results: DiagnosticAnswer[]) {
    try {
      await getData().flashcards.submitDiagnostic(results);
      router.replace('/cards');
    } catch (caught) {
      setError(toUserMessage(caught));
    }
  }

  if (error) {
    return (
      <Screen>
        <ErrorBanner message={error} onRetry={load} />
      </Screen>
    );
  }

  return (
    <Screen>
      {ready ? <DiagnosticStep onDone={(results) => void finish(results)} /> : <ActivityIndicator />}
    </Screen>
  );
}
