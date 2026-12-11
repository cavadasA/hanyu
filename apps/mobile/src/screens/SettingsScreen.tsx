import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { toUserMessage, type ThemePreference } from '@hanyu/data';
import { useRouter } from 'expo-router';
import { getData } from '../lib/data';
import { ReminderRow } from '../reminders/ReminderRow';
import { useSession } from '../session/SessionProvider';
import { useUserSettings } from '../settings/useUserSettings';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { ErrorBanner } from '../ui/ErrorBanner';
import { OptionRow } from '../ui/OptionRow';
import { Screen } from '../ui/Screen';
import { SettingsGroup } from '../ui/SettingsGroup';

const THEMES: readonly ThemePreference[] = ['light', 'dark', 'system'];
const THEME_LABELS: Record<ThemePreference, string> = { light: 'Claro', dark: 'Oscuro', system: 'Sistema' };
const SUPPORT_LANGUAGES = ['es', 'en'] as const;
const SUPPORT_LANGUAGE_LABELS = { es: 'Español', en: 'Inglés' } as const;

/**
 * Tú → ⚙ Ajustes: las decisiones de dispositivo y de cuenta. Lo que se estudia está en
 * Plan de estudio, y cómo se programan las tarjetas, en Repasos.
 */
export default function SettingsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { session, signOut, forgetDevice } = useSession();
  const { settings, loading, saving, error, load, save } = useUserSettings();
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  // P2: Apple exige poder borrar la cuenta desde la app. Dos confirmaciones;
  // el borrado lo hace el servidor (Edge Function delete-account).
  async function deleteAccountNow() {
    setDeleteError('');
    setDeleting(true);
    try {
      await getData().account.deleteAccount();
      await forgetDevice();
      await signOut().catch(() => undefined);
    } catch (caught) {
      setDeleteError(toUserMessage(caught));
    } finally {
      setDeleting(false);
    }
  }

  function confirmDeleteAccount() {
    Alert.alert(
      '¿Eliminar tu cuenta?',
      'Se borrarán tu progreso, tus mazos, tus repasos y tus simulacros. No se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Continuar',
          onPress: () =>
            Alert.alert('Última confirmación', 'Tu cuenta y todos tus datos se borrarán ahora.', [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Eliminar mi cuenta', style: 'destructive', onPress: () => void deleteAccountNow() },
            ]),
        },
      ],
    );
  }

  if (loading && !settings) {
    return (
      <Screen scroll={false} topInset={false}>
        <ActivityIndicator />
      </Screen>
    );
  }

  return (
    <Screen topInset={false}>
      {error ? <ErrorBanner message={error} onRetry={load} /> : null}

      <SettingsGroup title="NOTIFICACIONES">
        <ReminderRow />
      </SettingsGroup>

      {settings ? (
        <SettingsGroup title="PREFERENCIAS">
          <OptionRow
            label="Tema"
            value={settings.theme}
            options={THEMES}
            labels={THEME_LABELS}
            onChange={(theme) => void save({ theme })}
            disabled={saving}
          />
          <View style={styles.withHint}>
            <OptionRow
              label="Idioma de las traducciones"
              value={settings.support_language}
              options={SUPPORT_LANGUAGES}
              labels={SUPPORT_LANGUAGE_LABELS}
              onChange={(support_language) => void save({ support_language })}
              disabled={saving}
            />
            <Text style={[styles.hint, { color: colors.textMuted }]}>
              El de los significados y las ayudas de las tarjetas, las lecturas y los ejercicios.
            </Text>
          </View>
        </SettingsGroup>
      ) : null}

      <SettingsGroup title="CUENTA">
        <View style={styles.account}>
          <Text style={[styles.accountLabel, { color: colors.textMuted }]}>Correo</Text>
          <Text style={[styles.accountValue, { color: colors.text }]}>{session?.user?.email ?? '—'}</Text>
        </View>
        <Button label="Cerrar sesión" variant="secondary" onPress={signOut} />
        <View style={styles.buttons}>
          <Button label="Política de privacidad" variant="outline" onPress={() => router.push('/legal/privacidad?from=settings')} />
          <Button label="Términos de uso" variant="outline" onPress={() => router.push('/legal/terminos?from=settings')} />
        </View>
        <View style={styles.buttons}>
          {deleteError ? <ErrorBanner message={deleteError} /> : null}
          <Button
            label={deleting ? 'Eliminando…' : 'Eliminar cuenta'}
            variant="outline"
            disabled={deleting}
            onPress={confirmDeleteAccount}
          />
        </View>
      </SettingsGroup>
    </Screen>
  );
}

const styles = StyleSheet.create({
  withHint: { gap: tokens.spacing.xs },
  hint: { fontSize: tokens.fontSize.sm },
  account: { gap: 2 },
  accountLabel: { fontSize: tokens.fontSize.sm },
  accountValue: { fontSize: tokens.fontSize.md, fontWeight: '600' },
  buttons: { gap: tokens.spacing.sm },
});
