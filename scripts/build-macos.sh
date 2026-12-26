#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "$(uname -s)" != Darwin ]]; then
  echo 'This experimental build requires a native macOS shell.' >&2
  exit 1
fi
case "$(uname -m)" in
  arm64) cpu=aarch64; arch=arm64 ;;
  x86_64) cpu=x86_64; arch=x64 ;;
  *) exit 1 ;;
esac
xcrun --find clang >/dev/null
npm run version:check
node scripts/generate-macos-icon.mjs
# Build outputs stay in the repository's ignored releases directory.
export MIJIA_ARTIFACTS_ROOT="$PWD/releases"
# A stable signature keeps the keychain authorizations that ad-hoc builds lose.
identity="Mijia Desktop Local Signing"
if security find-identity -v -p codesigning 2>/dev/null | grep -q "$identity"; then
  echo "signing with local identity: $identity"
  npm run tauri -- build --ci --target "$cpu-apple-darwin" \
    --config "{\"bundle\":{\"macOS\":{\"signingIdentity\":\"$identity\"}}}" -- --locked
else
  echo "no local signing identity; run scripts/setup-macos-signing.sh first"
  npm run tauri -- build --ci --target "$cpu-apple-darwin" -- --locked
fi
node scripts/package-artifacts.mjs "macos-$arch"
