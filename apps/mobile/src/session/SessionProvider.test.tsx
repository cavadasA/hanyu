import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AppState, Pressable, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SessionProvider, useSession } from './SessionProvider';

const mockGetSession = jest.fn();
const mockSubscribeToAuthChanges = jest.fn((_handler: never) => () => undefined);
const mockStartAutoRefresh = jest.fn();
const mockStopAutoRefresh = jest.fn();
const mockClearReviewSession = jest.fn(async () => undefined);
const mockGetSettings = jest.fn();

jest.mock('../lib/reviewSessionStore', () => ({
  clearReviewSession: () => mockClearReviewSession(),
}));

const mockClearAllExamProgress = jest.fn(async () => undefined);
jest.mock('../exam/examProgressStore', () => ({
  clearAllExamProgress: () => mockClearAllExamProgress(),
}));

jest.mock('../lib/data', () => ({
  getData: () => ({
    auth: {
      getSession: () => mockGetSession(),
      subscribeToAuthChanges: (handler: unknown) => mockSubscribeToAuthChanges(handler as never),
      signOut: async () => undefined,
    },
    settings: { getSettings: () => mockGetSettings() },
    client: { auth: { startAutoRefresh: mockStartAutoRefresh, stopAutoRefresh: mockStopAutoRefresh } },
  }),
}));

function Probe() {
  const { session, loading, signOut } = useSession();
  return (
    <Pressable onPress={() => void signOut()}>
      <Text>{loading ? 'loading' : session ? 'signed-in' : 'signed-out'}</Text>
    </Pressable>
  );
}

describe('SessionProvider', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    mockGetSettings.mockReset();
    mockGetSettings.mockResolvedValue({ onboarding_completed_at: '2026-01-01T00:00:00.000Z' });
    mockGetSession.mockReset();
    mockStartAutoRefresh.mockClear();
    mockClearReviewSession.mockClear();
    mockClearAllExamProgress.mockClear();
    mockSubscribeToAuthChanges.mockImplementation((_handler: never) => () => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reports a signed-in session after bootstrap', async () => {
    mockGetSession.mockResolvedValue({ user: { id: 'user-1', email: 'a@b.com' } });

    await act(async () => {
      render(
        <SessionProvider>
          <Probe />
        </SessionProvider>,
      );
    });

    expect(screen.getByText('signed-in')).toBeTruthy();
  });

  it('reports signed-out when there is no session', async () => {
    mockGetSession.mockResolvedValue(null);

    await act(async () => {
      render(
        <SessionProvider>
          <Probe />
        </SessionProvider>,
      );
    });

    expect(screen.getByText('signed-out')).toBeTruthy();
  });

  it('reports signed-out when reading the session fails', async () => {
    mockGetSession.mockRejectedValue(new Error('boom'));

    await act(async () => {
      render(
        <SessionProvider>
          <Probe />
        </SessionProvider>,
      );
    });

    expect(screen.getByText('signed-out')).toBeTruthy();
  });

  it('starts token auto-refresh while the app is active', async () => {
    mockGetSession.mockResolvedValue(null);
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, handler) => {
      handler('active');
      return { remove: jest.fn() };
    });

    await act(async () => {
      render(
        <SessionProvider>
          <Probe />
        </SessionProvider>,
      );
    });

    expect(mockStartAutoRefresh).toHaveBeenCalled();
  });

  // La sesión de repaso a medias se guarda en el dispositivo sin dueño: sin
  // esto, quien entra después ve «Continue review» con las tarjetas de otro.
  it('olvida la sesión de repaso guardada al cerrar sesión', async () => {
    mockGetSession.mockResolvedValue({ user: { id: 'user-1' } });

    await act(async () => {
      render(
        <SessionProvider>
          <Probe />
        </SessionProvider>,
      );
    });
    await act(async () => {
      fireEvent.press(screen.getByText('signed-in'));
    });

    expect(mockClearReviewSession).toHaveBeenCalled();
  });

  it('olvida el simulacro a medias al cerrar sesión', async () => {
    mockGetSession.mockResolvedValue({ user: { id: 'user-1' } });

    await act(async () => {
      render(
        <SessionProvider>
          <Probe />
        </SessionProvider>,
      );
    });
    expect(mockClearAllExamProgress).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.press(screen.getByText('signed-in'));
    });

    expect(mockClearAllExamProgress).toHaveBeenCalled();
  });

  it('borra el histórico de tonos al cerrar sesión', async () => {
    mockGetSession.mockResolvedValue({ user: { id: 'user-1' } });
    await AsyncStorage.setItem('hanyu.tones.history.v1', '[{"at":"x","byTone":{}}]');

    await act(async () => {
      render(
        <SessionProvider>
          <Probe />
        </SessionProvider>,
      );
    });
    await act(async () => {
      fireEvent.press(screen.getByText('signed-in'));
    });

    expect(await AsyncStorage.getItem('hanyu.tones.history.v1')).toBeNull();
  });

  it('al arrancar con otra persona dentro, borra lo que dejó la anterior', async () => {
    // A cerró la app sin salir y su sesión caducó: al abrir entra B directamente.
    await AsyncStorage.setItem('hanyu.device.owner.v1', 'user-a');
    await AsyncStorage.setItem('hanyu.tones.history.v1', '[{"at":"x","byTone":{}}]');
    mockGetSession.mockResolvedValue({ user: { id: 'user-b' } });

    await act(async () => {
      render(
        <SessionProvider>
          <Probe />
        </SessionProvider>,
      );
    });

    await waitFor(async () => expect(await AsyncStorage.getItem('hanyu.device.owner.v1')).toBe('user-b'));
    expect(await AsyncStorage.getItem('hanyu.tones.history.v1')).toBeNull();
  });

  it('la misma persona al volver conserva su histórico', async () => {
    await AsyncStorage.setItem('hanyu.device.owner.v1', 'user-1');
    await AsyncStorage.setItem('hanyu.tones.history.v1', '[{"at":"x","byTone":{}}]');
    mockGetSession.mockResolvedValue({ user: { id: 'user-1' } });

    await act(async () => {
      render(
        <SessionProvider>
          <Probe />
        </SessionProvider>,
      );
    });

    expect(await AsyncStorage.getItem('hanyu.tones.history.v1')).not.toBeNull();
  });

  it('olvida la sesión de repaso guardada cuando entra otro usuario', async () => {
    let emit: (event: { session: unknown }) => void = () => undefined;
    mockSubscribeToAuthChanges.mockImplementation(((handler: typeof emit) => {
      emit = handler;
      return () => undefined;
    }) as never);
    mockGetSession.mockResolvedValue({ user: { id: 'user-1' } });

    await act(async () => {
      render(
        <SessionProvider>
          <Probe />
        </SessionProvider>,
      );
    });
    await act(async () => {
      emit({ session: { user: { id: 'user-1' } } });
    });
    expect(mockClearReviewSession).not.toHaveBeenCalled();

    await act(async () => {
      emit({ session: { user: { id: 'user-2' } } });
    });
    expect(mockClearReviewSession).toHaveBeenCalled();
  });

  // P1: la puerta de entrada necesita saber si este dispositivo ya tuvo cuenta
  // («Hola de nuevo» o bienvenida) y si el usuario terminó el onboarding.
  function EntryProbe() {
    const { knownDevice, onboarded, markOnboarded } = useSession();
    return (
      <Pressable onPress={() => void markOnboarded()}>
        <Text>{`device:${knownDevice} onboarded:${String(onboarded)}`}</Text>
      </Pressable>
    );
  }

  async function renderEntry() {
    await act(async () => {
      render(
        <SessionProvider>
          <EntryProbe />
        </SessionProvider>,
      );
    });
  }

  it('una instalación nueva sin sesión no es un dispositivo conocido', async () => {
    mockGetSession.mockResolvedValue(null);
    await renderEntry();
    expect(screen.getByText('device:false onboarded:null')).toBeTruthy();
  });

  it('con sesión recuerda el dispositivo y lee el onboarding del servidor', async () => {
    mockGetSession.mockResolvedValue({ user: { id: 'user-1' } });
    mockGetSettings.mockResolvedValue({ onboarding_completed_at: null });
    await renderEntry();

    expect(screen.getByText('device:true onboarded:false')).toBeTruthy();
    expect(await AsyncStorage.getItem('hanyu:known-device')).toBe('1');
  });

  it('sin red, el onboarding queda desconocido y no se bloquea al usuario', async () => {
    mockGetSession.mockResolvedValue({ user: { id: 'user-1' } });
    mockGetSettings.mockRejectedValue(new Error('Network request failed'));
    await renderEntry();

    expect(screen.getByText('device:true onboarded:null')).toBeTruthy();
  });

  it('markOnboarded lo da por hecho y lo recuerda sin volver a preguntar', async () => {
    mockGetSession.mockResolvedValue({ user: { id: 'user-1' } });
    mockGetSettings.mockResolvedValue({ onboarding_completed_at: null });
    await renderEntry();

    await act(async () => {
      fireEvent.press(screen.getByText('device:true onboarded:false'));
    });
    expect(screen.getByText('device:true onboarded:true')).toBeTruthy();
    expect(await AsyncStorage.getItem('hanyu:onboarded:user-1')).toBe('1');
  });
});
