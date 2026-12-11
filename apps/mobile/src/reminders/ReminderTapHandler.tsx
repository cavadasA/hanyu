import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';

/**
 * Tocar el recordatorio lleva a Hoy (o a la ruta que traiga el aviso). Con la app
 * abierta el aviso también se enseña, sin sonido.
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
      router.push(typeof url === 'string' && url.startsWith('/') ? (url as '/today') : '/today');
    });
    return () => subscription.remove();
  }, [router]);

  return null;
}
