import { useState } from 'react';
import { Link } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { toUserMessage } from '@hanyu/data';
import { getData } from '../../src/lib/data';
import { tokens } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/ThemeProvider';
import { AuthScaffold } from '../../src/ui/AuthScaffold';
import { AuthField } from '../../src/ui/AuthField';
import { AuthSubmit } from '../../src/ui/AuthSubmit';
import { ErrorBanner } from '../../src/ui/ErrorBanner';
import { NoticeBanner } from '../../src/ui/NoticeBanner';

const MIN_PASSWORD = 8;

/** Lo que se puede decir sin preguntar al servidor, que con campos vacíos sólo
 * devolvía «No se pudo crear la cuenta». */
function validate(email: string, password: string): string {
  if (!email) return 'Escribe tu correo electrónico.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Ese correo no parece válido.';
  if (password.length < MIN_PASSWORD) return `La contraseña necesita al menos ${MIN_PASSWORD} caracteres.`;
  return '';
}

export default function SignUp() {
  const { colors } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setNotice('');
    const invalid = validate(email.trim(), password);
    if (invalid) {
      setError(invalid);
      return;
    }

    setBusy(true);
    setError('');

    try {
      const result = await getData().auth.signUp({ email: email.trim(), password });
      if (!result.session) {
        setNotice('Revisa tu correo para confirmar la cuenta y vuelve aquí para entrar.');
      }
    } catch (caught) {
      setError(toUserMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScaffold title="Crea tu cuenta">
      {error ? <ErrorBanner message={error} /> : null}
      {notice ? <NoticeBanner message={notice} /> : null}

      <AuthField
        label="Correo electrónico"
        placeholder="tu@ejemplo.com"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          setError('');
        }}
      />

      <AuthField
        label="Contraseña"
        placeholder={`Al menos ${MIN_PASSWORD} caracteres`}
        secure
        autoComplete="new-password"
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          setError('');
        }}
      />

      <AuthSubmit label="Crear cuenta" busyLabel="Creando…" busy={busy} onPress={submit} />

      <Text style={[styles.legal, { color: colors.textMuted }]}>
        Al crear la cuenta aceptas los{' '}
        <Link href="/legal/terminos?from=sign-up" style={{ color: colors.vermilion, fontWeight: '700' }}>Términos de uso</Link>
        {' '}y la{' '}
        <Link href="/legal/privacidad?from=sign-up" style={{ color: colors.vermilion, fontWeight: '700' }}>Política de privacidad</Link>
        .
      </Text>

      <View style={styles.footer}>
        <Text style={{ color: colors.textMuted, fontSize: tokens.fontSize.sm }}>
          ¿Ya tienes cuenta?{' '}
        </Text>
        <Link href="/sign-in" style={[styles.footerLink, { color: colors.vermilion }]}>
          Entrar
        </Link>
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: tokens.spacing.lg,
  },
  footerLink: { fontSize: tokens.fontSize.sm, fontWeight: '700' },
  legal: { fontSize: tokens.fontSize.sm, textAlign: 'center', marginTop: tokens.spacing.md, lineHeight: 20 },
});
