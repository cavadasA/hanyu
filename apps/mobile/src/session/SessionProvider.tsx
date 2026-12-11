import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getData } from '../lib/data';
import { clearReviewSession } from '../lib/reviewSessionStore';
import { clearAllExamProgress } from '../exam/examProgressStore';
import { clearToneHistory } from '../tones/toneHistory';
import { resetReminders } from '../reminders/reminders';

type Session = { user?: { id: string; email?: string } } | null;

interface SessionValue {
  session: Session;
  loading: boolean;
  /** Este dispositivo ya tuvo una sesión: sin ella, se vuelve a «Hola de nuevo» y no a la bienvenida. */
  knownDevice: boolean;
  /**
   * Si el usuario terminó el onboarding. undefined mientras se comprueba; null
   * si no hay sesión o no se pudo saber (sin red): en ese caso no se le bloquea.
   */
  onboarded: boolean | null | undefined;
  markOnboarded: () => Promise<void>;
  /** Olvida que el dispositivo tuvo cuenta: tras borrarla, vuelve la bienvenida. */
  forgetDevice: () => Promise<void>;
  signOut: () => Promise<void>;
}

const KNOWN_DEVICE_KEY = 'hanyu:known-device';
const onboardedKey = (userId: string) => `hanyu:onboarded:${userId}`;

const SessionContext = createContext<SessionValue>({
  session: null,
  loading: true,
  knownDevice: false,
  onboarded: null,
  markOnboarded: async () => undefined,
  forgetDevice: async () => undefined,
  signOut: async () => undefined,
});

/** De quién es lo guardado en el dispositivo (sesión de repaso, tonos, avisos). */
const OWNER_KEY = 'hanyu.device.owner.v1';

async function forgetDeviceData(): Promise<void> {
  await Promise.all([clearReviewSession(), clearToneHistory(), resetReminders()]).catch(() => undefined);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [deviceLoading, setDeviceLoading] = useState(true);
  const [knownDevice, setKnownDevice] = useState(false);
  const [onboarded, setOnboarded] = useState<boolean | null | undefined>(null);
  const loading = sessionLoading || deviceLoading;
  // La sesión de repaso a medias se guarda en el dispositivo sin dueño. Cuando
  // cambia quién está dentro, deja de ser suya y se olvida.
  const userIdRef = useRef<string | null>(null);

  useEffect(() => {
    const next = session?.user?.id ?? null;
    if (userIdRef.current && userIdRef.current !== next) {
      void forgetDeviceData();
    }
    userIdRef.current = next;
    // Al arrancar con una sesión que ya no vale no se pasa por el usuario anterior:
    // el dueño guardado dice si lo que hay en el dispositivo es de otra persona.
    if (next) {
      void AsyncStorage.getItem(OWNER_KEY)
        .then(async (owner) => {
          if (owner && owner !== next) await forgetDeviceData();
          await AsyncStorage.setItem(OWNER_KEY, next);
        })
        .catch(() => undefined);
    }
  }, [session]);

  useEffect(() => {
    let disposed = false;
    const data = getData();

    data.auth
      .getSession()
      .then((active) => {
        if (!disposed) {
          setSession((active as Session) ?? null);
        }
      })
      .catch(() => {
        if (!disposed) {
          setSession(null);
        }
      })
      .finally(() => {
        if (!disposed) {
          setSessionLoading(false);
        }
      });

    AsyncStorage.getItem(KNOWN_DEVICE_KEY)
      .then((value) => {
        if (!disposed && value === '1') setKnownDevice(true);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!disposed) setDeviceLoading(false);
      });

    const unsubscribe = data.auth.subscribeToAuthChanges(({ session: next }) => {
      if (!disposed) {
        setSession((next as Session) ?? null);
        setSessionLoading(false);
      }
    });

    return () => {
      disposed = true;
      unsubscribe();
    };
  }, []);

  // Quién terminó el onboarding se guarda en el servidor; el dispositivo
  // recuerda la respuesta buena para no preguntar en cada arranque.
  const userId = session?.user?.id ?? null;
  useEffect(() => {
    if (!userId) {
      setOnboarded(null);
      return;
    }

    let disposed = false;
    setKnownDevice(true);
    void AsyncStorage.setItem(KNOWN_DEVICE_KEY, '1').catch(() => undefined);
    setOnboarded(undefined);

    (async () => {
      try {
        if ((await AsyncStorage.getItem(onboardedKey(userId))) === '1') {
          if (!disposed) setOnboarded(true);
          return;
        }
        const settings = await getData().settings.getSettings();
        const done = Boolean(settings?.onboarding_completed_at);
        if (done) await AsyncStorage.setItem(onboardedKey(userId), '1');
        if (!disposed) setOnboarded(done);
      } catch {
        if (!disposed) setOnboarded(null);
      }
    })();

    return () => {
      disposed = true;
    };
  }, [userId]);

  useEffect(() => {
    const auth = getData().client.auth;

    const apply = (state: AppStateStatus) => {
      if (state === 'active') {
        auth.startAutoRefresh();
      } else {
        auth.stopAutoRefresh();
      }
    };

    apply(AppState.currentState);
    const subscription = AppState.addEventListener('change', apply);

    return () => {
      subscription.remove();
      auth.stopAutoRefresh();
    };
  }, []);

  const value = useMemo<SessionValue>(
    () => ({
      session,
      loading,
      knownDevice,
      onboarded,
      markOnboarded: async () => {
        if (userId) await AsyncStorage.setItem(onboardedKey(userId), '1').catch(() => undefined);
        setOnboarded(true);
      },
      forgetDevice: async () => {
        await AsyncStorage.removeItem(KNOWN_DEVICE_KEY).catch(() => undefined);
        if (userId) await AsyncStorage.removeItem(onboardedKey(userId)).catch(() => undefined);
        setKnownDevice(false);
      },
      signOut: async () => {
        await getData().auth.signOut();
        await clearReviewSession();
        // El simulacro a medias va por usuario, pero no se queda en un dispositivo del que se salió.
        await clearAllExamProgress();
        // El histórico de tonos es del dispositivo, sin dueño: se va con quien sale.
        await clearToneHistory();
        await resetReminders();
        setSession(null);
      },
    }),
    [session, loading, knownDevice, onboarded, userId],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  return useContext(SessionContext);
}
