import { ActivityIndicator, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { ExamRunner } from '../../src/exam/ExamRunner';
import { useSession } from '../../src/session/SessionProvider';

/**
 * `/exam/next`: la primera forma que el alumno no ha hecho; `/exam/B`: esa forma.
 *
 * Fuera de (app): sin barra de pestañas durante los 51 minutos. Antes, un toque
 * en «Hoy» a mitad del 听力 sacaba del examen sin aviso.
 */
export default function ExamRoute() {
  const { form } = useLocalSearchParams<{ form?: string }>();
  const { session, loading } = useSession();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }
  if (!session) return <Redirect href="/sign-in" />;

  return <ExamRunner formCode={!form || form === 'next' ? null : form} />;
}
