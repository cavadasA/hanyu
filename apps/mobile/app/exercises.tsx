import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { ExerciseSessionScreen } from '../src/screens/ExerciseSessionScreen';
import { useSession } from '../src/session/SessionProvider';

/**
 * `/exercises`: la sesión de ejercicios a pantalla completa, fuera de (app),
 * como el lector y el simulacro. `?mistakes=1,2` practica esas palabras.
 */
export default function ExercisesRoute() {
  const { session, loading } = useSession();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }
  if (!session) return <Redirect href="/sign-in" />;

  return <ExerciseSessionScreen />;
}
