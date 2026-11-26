import { Stack } from 'expo-router';

// Al entrar desde otra pestaña (openInTab), el índice queda debajo.
export const unstable_settings = { initialRouteName: 'index' };

export default function ReadingsLayout() {
  return <Stack initialRouteName="index" screenOptions={{ headerShown: false }} />;
}
