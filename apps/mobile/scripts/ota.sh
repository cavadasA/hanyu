#!/usr/bin/env bash
# Publica una actualización OTA (EAS Update, canal production) para iOS.
#
#   - Aparta .env.local para que el bundle apunte al Supabase de .env (remoto)
#     y lo devuelve al terminar, falle o no.
#   - Exporta .env al entorno: con --environment (obligatorio sin interacción)
#     EAS carga sus propias variables, y así las de .env se incrustan seguro.
#   - Comprueba en un export de JS plano que el bundle lleva la URL remota y
#     no la local antes de publicar nada.
#
# Sólo llega a los builds con el mismo fingerprint nativo; si cambia algo
# nativo, hace falta un build nuevo (npm run testflight).
#
# Uso: bash scripts/ota.sh "Mensaje de la actualización"
#
# Ojo: los scripts de package.json entran en el fingerprint. Cambiar ahí el
# script `ota` para que llame a este fichero dejaría las OTA sin llegar al
# build que ya está en TestFlight; se hará junto al próximo build nativo.
set -euo pipefail

MESSAGE="${1:?Falta el mensaje: bash scripts/ota.sh \"Qué cambia\"}"
MOBILE_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$MOBILE_DIR"

if [ -f .env.local ]; then
  mv .env.local .env.local.ota-off
  trap 'mv -f "$MOBILE_DIR/.env.local.ota-off" "$MOBILE_DIR/.env.local"' EXIT
fi
grep -q '^EXPO_PUBLIC_SUPABASE_URL=https://' .env || { echo "✗ .env no apunta a un Supabase https" >&2; exit 1; }
set -a
# shellcheck disable=SC1091
. ./.env
set +a

CHECK="$(mktemp -d)"
echo "▶ comprobación del bundle"
npx expo export --platform ios --no-bytecode --output-dir "$CHECK" > /dev/null
BUNDLE="$(ls "$CHECK"/_expo/static/js/ios/*.js | head -1)"
grep -q "\"$EXPO_PUBLIC_SUPABASE_URL\"" "$BUNDLE" || { echo "✗ El bundle no lleva la URL de .env" >&2; exit 1; }
if grep -qE '127\.0\.0\.1:5632|localhost:5632' "$BUNDLE"; then
  echo "✗ El bundle apunta al Supabase local" >&2; exit 1
fi
rm -rf "$CHECK"

echo "▶ publicación"
npx eas-cli@latest update --channel production --platform ios --environment production \
  --message "$MESSAGE" --non-interactive
