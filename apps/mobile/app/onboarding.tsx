import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { OnboardingFlow } from '../src/onboarding/OnboardingFlow';
import { useSession } from '../src/session/SessionProvider';
import { Screen } from '../src/ui/Screen';

// Fuera de las pestañas: el onboarding ocupa la pantalla entera.
export default function OnboardingRoute() {
  const { session, loading, onboarded } = useSession();

  if (loading || (session && onboarded === undefined)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }
  if (!session) return <Redirect href="/welcome" />;
  if (onboarded === true) return <Redirect href="/today" />;

  return (
    <Screen>
      <OnboardingFlow />
    </Screen>
  );
}
