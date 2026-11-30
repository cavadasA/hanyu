#!/usr/bin/env bash
# Añade a un .xcarchive los dSYM de los frameworks precompilados de React Native
# (React.framework, ReactNativeDependencies.framework) y de Hermes
# (hermesvm.framework). Sin ellos, App Store Connect avisa «Upload Symbols
# Failed» y los fallos dentro de esas librerías salen sin símbolos.
#
# Las versiones salen de lo instalado (react-native/package.json y la versión de
# hermes-engine en ios/Podfile.lock), y los dSYM se descargan de Maven Central,
# donde Meta los publica junto a los binarios. Antes de copiarlos se comprueba
# que el UUID de cada dSYM coincide con el del binario del archivo.
#
# Uso: scripts/add-prebuilt-dsyms.sh <ruta/al/Hanyu.xcarchive>
set -euo pipefail

ARCHIVE="${1:?Uso: $0 <ruta/al/.xcarchive>}"
MOBILE_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP="$(find "$ARCHIVE/Products/Applications" -maxdepth 1 -name '*.app' | head -1)"
DSYMS_DIR="$ARCHIVE/dSYMs"
CACHE="${HANYU_DSYM_CACHE:-$HOME/Library/Caches/hanyu-dsyms}"
MAVEN="https://repo1.maven.org/maven2/com/facebook"

[ -d "$APP" ] || { echo "No encuentro la .app dentro de $ARCHIVE" >&2; exit 1; }

RN_VERSION="$(node -p "require(require.resolve('react-native/package.json', { paths: ['$MOBILE_DIR'] })).version")"
HERMES_VERSION="$(sed -nE 's/^  - hermes-engine \(([^)]+)\):?$/\1/p' "$MOBILE_DIR/ios/Podfile.lock" | head -1)"
[ -n "$HERMES_VERSION" ] || { echo "No encuentro la versión de hermes-engine en ios/Podfile.lock" >&2; exit 1; }

fetch() { # fetch <url> <destino.tar.gz>
  if [ ! -s "$2" ]; then
    curl -fsSL "$1" -o "$2.tmp" || { echo "No se pudo descargar $1" >&2; rm -f "$2.tmp"; exit 1; }
    mv -f "$2.tmp" "$2"
  fi
}

# El dwarfdump de Xcode (xcrun): el de LLVM/Homebrew no acepta las mismas opciones.
uuids() { xcrun dwarfdump --uuid "$1" | awk '/^UUID:/ {print $2}' | sort; }

mkdir -p "$CACHE" "$DSYMS_DIR"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

fetch "$MAVEN/react/react-native-artifacts/$RN_VERSION/react-native-artifacts-$RN_VERSION-reactnative-core-dSYM-release.tar.gz" \
  "$CACHE/rn-core-$RN_VERSION.tar.gz"
fetch "$MAVEN/react/react-native-artifacts/$RN_VERSION/react-native-artifacts-$RN_VERSION-reactnative-dependencies-dSYM-release.tar.gz" \
  "$CACHE/rn-deps-$RN_VERSION.tar.gz"
fetch "$MAVEN/hermes/hermes-ios/$HERMES_VERSION/hermes-ios-$HERMES_VERSION-hermes-framework-dSYM-release.tar.gz" \
  "$CACHE/hermes-$HERMES_VERSION.tar.gz"

for t in "$CACHE/rn-core-$RN_VERSION.tar.gz" "$CACHE/rn-deps-$RN_VERSION.tar.gz" "$CACHE/hermes-$HERMES_VERSION.tar.gz"; do
  tar -xzf "$t" -C "$WORK"
done

status=0
for framework in React ReactNativeDependencies hermesvm; do
  binary="$APP/Frameworks/$framework.framework/$framework"
  [ -f "$binary" ] || { echo "· $framework.framework no está en la app; se omite"; continue; }
  want="$(uuids "$binary")"
  found=""
  # Los tarballs traen un dSYM por plataforma (iphoneos, simulador, catalyst…):
  # vale el que tenga exactamente los UUID del binario archivado.
  while IFS= read -r dsym; do
    if [ "$(uuids "$dsym")" = "$want" ]; then found="$dsym"; break; fi
  done < <(find "$WORK" -type d -name "$framework.framework.dSYM")
  if [ -n "$found" ]; then
    rm -rf "$DSYMS_DIR/$framework.framework.dSYM"
    cp -R "$found" "$DSYMS_DIR/"
    echo "✓ $framework.framework.dSYM ($(echo $want | tr '\n' ' '))"
  else
    echo "✗ Ningún dSYM publicado coincide con $framework.framework ($(echo $want | tr '\n' ' '))" >&2
    status=1
  fi
done
exit $status
