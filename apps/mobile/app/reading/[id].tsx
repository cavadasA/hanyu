import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { ReadingDetailScreen } from '../../src/screens/ReadingDetailScreen';
import { useSession } from '../../src/session/SessionProvider';

/**
 * `/reading/<slug>`: el lector a pantalla completa. Fuera de (app), como el
 * simulacro: sin barra de pestañas, que tapaba la barra de audio y robaba
 * sitio al texto.
 */
export default function ReadingRoute() {
  const { session, loading } = useSession();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }
  if (!session) return <Redirect href="/sign-in" />;

  return <ReadingDetailScreen />;
}
