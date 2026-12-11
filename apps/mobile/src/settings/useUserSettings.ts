import { useCallback, useState } from 'react';
import { toUserMessage, type UserSettings } from '@hanyu/data';
import { useFocusEffect } from 'expo-router';
import { getData } from '../lib/data';
import { useOfflineReview } from '../offline/OfflineReviewProvider';
import { useTheme } from '../theme/ThemeProvider';

/**
 * Los ajustes del usuario para las pantallas que los editan (Plan de estudio, Ajustes,
 * Ajustes de repaso). Se releen al recibir el foco: Hoy puede haber subido el nivel u
 * otra pantalla cambiado algo. Guardar es optimista y deshace el cambio si falla.
 */
export function useUserSettings() {
  const { setPreference } = useTheme();
  const { updateReviewSettings } = useOfflineReview();
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setSettings((await getData().settings.getSettings()) as UserSettings);
    } catch (caught) {
      setError(toUserMessage(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function save(patch: Partial<UserSettings>): Promise<boolean> {
    if (saving) return false;
    const previous = settings;
    setSaving(true);
    setError('');
    setSettings((current) => (current ? { ...current, ...patch } : current));
    if (patch.theme) setPreference(patch.theme);

    try {
      const saved = (await getData().settings.updateSettings(patch)) as UserSettings;
      setSettings((current) => (current ? { ...current, ...saved } : saved));
      if (patch.request_retention !== undefined) {
        updateReviewSettings({ request_retention: saved.request_retention ?? patch.request_retention });
      }
      return true;
    } catch (caught) {
      setSettings(previous);
      if (patch.theme && previous?.theme) setPreference(previous.theme);
      setError(toUserMessage(caught));
      return false;
    } finally {
      setSaving(false);
    }
  }

  return { settings, setSettings, loading, saving, setSaving, error, setError, load, save };
}
