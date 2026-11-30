#!/usr/bin/env bash
# Compila la app en Release y la sube a TestFlight, todo en local con Xcode
# (sin EAS ni servicios de Expo).
#
#   1. Aparta .env.local para que el build apunte al Supabase de .env (remoto),
#      y lo devuelve al terminar, falle o no.
#   2. Regenera ios/ con `expo prebuild` (incluye el plugin de escenas de iOS 27)
#      y deja package.json como estaba.
#   3. pod install, archivo en Release firmado con el equipo, y comprobación de
#      que el JS empaquetado no apunta al Supabase local.
#   4. Añade los dSYM de React Native y Hermes (scripts/add-prebuilt-dsyms.sh).
#   5. Exporta y sube a App Store Connect. Hace falta la cuenta del equipo
#      iniciada en Xcode → Ajustes → Cuentas. Si la subida falla, deja el archivo
#      en el Organizer de Xcode para subirlo con «Distribute App».
#
# Antes de cada subida, sube `expo.ios.buildNumber` en app.json: App Store
# Connect rechaza un número de build repetido para la misma versión.
#
# Uso: npm run testflight -w apps/mobile   (o bash scripts/testflight.sh)
set -euo pipefail

TEAM_ID="69M5ZFRCZ5"
MOBILE_DIR="$(cd "$(dirname "$0")/.." && pwd)"
REPO_DIR="$(cd "$MOBILE_DIR/../.." && pwd)"
OUT="${HANYU_TESTFLIGHT_OUT:-$MOBILE_DIR/ios/build/testflight}"
ARCHIVE="$OUT/Hanyu.xcarchive"
cd "$MOBILE_DIR"

VERSION="$(node -p "require('./app.json').expo.version")"
BUILD="$(node -p "require('./app.json').expo.ios.buildNumber")"
echo "▶ Hanyu $VERSION ($BUILD)"

if [ -f .env.local ]; then
  mv .env.local .env.local.testflight-off
  trap 'mv -f "$MOBILE_DIR/.env.local.testflight-off" "$MOBILE_DIR/.env.local"' EXIT
fi
grep -q '^EXPO_PUBLIC_SUPABASE_URL=https://' .env || { echo "✗ .env no apunta a un Supabase https" >&2; exit 1; }

echo "▶ expo prebuild"
npx expo prebuild -p ios --clean --no-install >/dev/null
git -C "$REPO_DIR" restore -- apps/mobile/package.json

echo "▶ pod install"
(cd ios && LANG=en_US.UTF-8 EXPO_USE_PRECOMPILED_MODULES=0 pod install >/dev/null)

echo "▶ archivo en Release"
rm -rf "$OUT" && mkdir -p "$OUT"
(cd ios && xcodebuild -workspace Hanyu.xcworkspace -scheme Hanyu -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$ARCHIVE" -allowProvisioningUpdates \
  DEVELOPMENT_TEAM="$TEAM_ID" CODE_SIGN_STYLE=Automatic archive > "$OUT/archive.log" 2>&1) \
  || { grep -E "error:" "$OUT/archive.log" | head -20 >&2; echo "✗ Falló el archivo; log en $OUT/archive.log" >&2; exit 1; }

BUNDLE="$ARCHIVE/Products/Applications/Hanyu.app/main.jsbundle"
if strings "$BUNDLE" | grep -qE '127\.0\.0\.1|localhost:5632'; then
  echo "✗ El JS empaquetado apunta al Supabase local" >&2; exit 1
fi

echo "▶ dSYM de React Native y Hermes"
"$MOBILE_DIR/scripts/add-prebuilt-dsyms.sh" "$ARCHIVE"

echo "▶ subida a App Store Connect"
if xcodebuild -exportArchive -archivePath "$ARCHIVE" \
  -exportOptionsPlist "$MOBILE_DIR/scripts/ExportOptions.plist" \
  -exportPath "$OUT/export" -allowProvisioningUpdates > "$OUT/export.log" 2>&1; then
  grep -E "Upload succeeded|warning:" "$OUT/export.log" || true
  echo "✓ Subido Hanyu $VERSION ($BUILD). Aparecerá en TestFlight cuando Apple lo procese."
else
  grep -E "error:|required" "$OUT/export.log" >&2 || true
  ORGANIZER="$HOME/Library/Developer/Xcode/Archives/$(date +%Y-%m-%d)"
  mkdir -p "$ORGANIZER"
  cp -R "$ARCHIVE" "$ORGANIZER/Hanyu $VERSION ($BUILD).xcarchive"
  open "$ORGANIZER/Hanyu $VERSION ($BUILD).xcarchive"
  echo "✗ No se pudo subir desde la línea de comandos. El archivo está abierto en el Organizer:" >&2
  echo "  Distribute App → TestFlight & App Store → Upload." >&2
  exit 1
fi
