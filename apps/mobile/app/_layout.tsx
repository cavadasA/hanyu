import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider } from '../src/session/SessionProvider';
import { OfflineReviewProvider } from '../src/offline/OfflineReviewProvider';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppErrorBoundary } from '../src/ui/AppErrorBoundary';
import { ReminderTapHandler } from '../src/reminders/ReminderTapHandler';
import { RootStack } from '../src/navigation/RootStack';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppErrorBoundary>
        <SessionProvider>
          <OfflineReviewProvider>
            <ThemeProvider>
              <StatusBar style="auto" />
              <ReminderTapHandler />
              <RootStack />
            </ThemeProvider>
          </OfflineReviewProvider>
        </SessionProvider>
      </AppErrorBoundary>
    </SafeAreaProvider>
  );
}
