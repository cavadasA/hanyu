import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { ToneDrillScreen } from '../src/screens/ToneDrillScreen';
import { useSession } from '../src/session/SessionProvider';

/**
 * `/tones`: el entrenador de tonos a pantalla completa, fuera de (app), como la
 * sesión de ejercicios: sin la barra de pestañas tapando «Siguiente».
 */
export default function TonesRoute() {
  const { session, loading } = useSession();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }
  if (!session) return <Redirect href="/sign-in" />;

  return <ToneDrillScreen />;
}
