import { useEffect } from 'react';
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { openTabFromActivity } from '../navigation/leaveActivity';
import { refreshReminders } from './reminders';

/**
 * Tocar el recordatorio lleva a Hoy (o a la ruta que traiga el aviso). Con la app
 * abierta el aviso también se enseña, sin sonido. Al salir de la app los avisos se
 * rehacen con lo hecho hoy, se haya terminado donde se haya terminado.
 */
export function ReminderTapHandler() {
  const router = useRouter();

  useEffect(() => {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const url = response.notification.request.content.data?.url;
      // Con una actividad abierta, un push apilaba otra copia de las pestañas encima.
      openTabFromActivity(router, typeof url === 'string' && url.startsWith('/') ? (url as '/today') : '/today');
    });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'background') void refreshReminders();
    });
    return () => {
      subscription.remove();
      appState.remove();
    };
  }, [router]);

  return null;
}
