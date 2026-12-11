import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { tokens } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { OptionRow } from '../ui/OptionRow';
import { REMINDER_TIMES, type ReminderTime } from './plan';
import {
  disableReminders,
  enableReminders,
  loadReminderPrefs,
  notificationsAllowed,
  sendTestReminder,
} from './reminders';

type Choice = 'off' | ReminderTime;

const CHOICES: readonly Choice[] = ['off', ...REMINDER_TIMES];
const LABELS: Record<Choice, string> = { off: 'No', '08:00': '8:00', '13:00': '13:00', '19:00': '19:00', '21:30': '21:30' };

/** «Recordatorio diario» en Tú → Ajustes: la hora del aviso, o ninguno. */
export function ReminderRow() {
  const { colors } = useTheme();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  const [tested, setTested] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadReminderPrefs().then(async (prefs) => {
      // Activado pero sin permiso (se quitó en Ajustes): que no parezca que funciona.
      const blocked = prefs.enabled && !(await notificationsAllowed());
      if (cancelled) return;
      setChoice(prefs.enabled ? prefs.time : 'off');
      setDenied(blocked);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function change(next: Choice) {
    setBusy(true);
    setDenied(false);
    setTested(false);
    try {
      if (next === 'off') {
        await disableReminders();
        setChoice('off');
      } else if ((await enableReminders(next)) === 'enabled') {
        setChoice(next);
      } else {
        setChoice('off');
        setDenied(true);
      }
    } finally {
      setBusy(false);
    }
  }

  if (choice === null) return null;

  return (
    <View style={styles.root}>
      <OptionRow
        label="Recordatorio diario"
        value={choice}
        options={CHOICES}
        labels={LABELS}
        onChange={change}
        disabled={busy}
      />
      {denied ? (
        <Pressable accessibilityRole="link" onPress={() => void Linking.openSettings()}>
          <Text style={[styles.note, { color: colors.vermilion }]}>
            Para recibirlo, permite las notificaciones de Hanyu en Ajustes.
          </Text>
        </Pressable>
      ) : (
        <Text style={[styles.note, { color: colors.textMuted }]}>
          {choice === 'off'
            ? 'Un aviso a la hora que elijas, con tu racha y lo que tienes pendiente.'
            : 'Si ya has hecho la sesión del día, ese día no te avisa.'}
        </Text>
      )}
      {choice !== 'off' && !denied ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => void sendTestReminder().then((sent) => (sent ? setTested(true) : setDenied(true)))}
          hitSlop={8}
        >
          <Text style={[styles.note, styles.link, { color: colors.vermilion }]}>
            {tested ? 'Te llegará en unos segundos.' : 'Probar el aviso'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: tokens.spacing.xs },
  note: { fontSize: tokens.fontSize.xs, lineHeight: 18 },
  link: { fontWeight: '600' },
});
